import { Suspense, memo, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerspectiveCamera, PCFShadowMap, Vector3 } from 'three'
import { Clay, Track, Playthings } from './Track'
import { Racer } from './sim.js'
import {
  commentary,
  impact,
  ordinal,
  silence,
  effect,
  loadClips,
  startClock,
  spokenLine,
  type Creature,
  type Finish,
  type Cue,
} from './game'
import { useModels, type Model } from './Toy'
import { Snowplay, snowplay, lane } from './Snowplay'
import { Countdown } from './Countdown'
import { Controls } from './Controls'

type Props = { team: Creature[]; finish: (f: Finish) => void; recover: () => void }
type Input = { keys: Set<string>; gear: number }
const best = (r: Racer) =>
  Math.max(
    0,
    r.gears.findIndex((g) => g.world === r.world),
  )
function setup(models: Model[], team: Creature[]) {
  const racers = models.map((m) => m.r)
  const player = racers[0]
  const skills = [0.92, 0.7, 0.54]
  let clock = -3,
    previous = 0,
    started = false,
    last = -5,
    rank = 1,
    world = player.world,
    split = 0
  const splits: Finish['splits'] = []
  let lastRival: number | undefined
  const mic = commentary(team[0])
  const air = racers.map(() => false)
  const distance = (i: number) => Math.abs(racers[i].x - player.x)
  const volume = (i: number) => (i ? 0.35 / (1 + distance(i) * 0.25) : 1)
  const snow = snowplay(racers, (target, thrower) => {
    if (thrower !== undefined) impact('snowball', volume(target))
    if (thrower === 0) say('snow')
    else if (!target) say('hit')
  })
  let stretch = false,
    joke = false,
    mismatch = 0
  function say(key: Cue) {
    if (!['finish', 'won', 'fall', 'terrain', 'stretch', 'snow'].includes(key) && clock - last < 0.85) return
    const next = mic.say(key)
    if (!next) return
    last = clock
  }
  function step(dt: number, { keys, gear }: Input) {
    clock += Math.min(dt, 0.1)
    const down = (...codes: string[]) => codes.some((c) => keys.has(c))
    if (clock >= 0 && !player.finishedAt) {
      if (!started&&clock>=1) {
        started=true
        say('start')
      }
      if(clock<dt){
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
        for (const e of events) {
          if (e.type === 'hit') impact(e.kind ?? 'bauble', volume(i))
          if (e.type === 'fall' || e.type === 'up' || e.type === 'gear') impact(e.type, volume(i))
        }
        if (r.data.qpos[2] > r.meta.z0 + 0.28) air[i] = true
        if (air[i] && r.data.qpos[2] < r.meta.z0 + 0.06) {
          impact('land', volume(i) * Math.min(1, 0.22 + Math.abs(r.speed) * 0.13))
          air[i] = false
        }
        if (i) return
        for (const e of events) {
          if (e.type === 'fall') {
            say('fall')
          }
          if (e.type === 'terrain' || e.type === 'finish') {
            splits.push({ world, gear: r.gear, seconds: r.time - split })
            split = r.time
            world = r.world
            if (e.type === 'terrain') say('terrain')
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
    if (clock > 0 && place < rank) {
      impact('pass')
    }
    if (clock > 0 && !player.finishedAt) {
      if (!stretch && player.progress > 0.8) {
        stretch = true
        say('stretch')
      } else if (!joke && clock >= 5 && clock - last >= 1.2) {
        joke = true
        say('pace')
      } else if (place !== rank && clock > 1.4) say(place < rank ? 'pass' : place === 4 ? 'last' : 'lost')
      else if (clock - last > 4.5) say(place === 4 ? 'last' : 'pace')
    }
    rank = place
    mismatch =
      !player.finishedAt && clock > 0 && player.gears[player.gear].world !== player.world ? mismatch + dt : 0
    const hint = mismatch >= 1.5 ? best(player) : -1
    if (clock < previous + 0.065 && previous) return
    previous = clock
    const time = player.finishedAt ?? player.time
    if (!lastRival && racers.slice(1).every((r) => r.finishedAt !== null)) lastRival = time
    const cutoff = Math.min(120, (lastRival ?? Infinity) + 30)
    const dnf = !player.finishedAt && time >= cutoff
    const hazard = player.threat(3)
    const result = dnf
      ? {
          dnf: true,
          place: 4,
          time,
          falls: player.falls,
          splits,
          order: [...order.filter((i) => i !== 0), 0],
        }
      : player.finishedAt && clock > time + 1.2
        ? { place, time, falls: player.falls, splits, order }
        : undefined
    return {
      clock,
      place,
      time,
      order,
      world,
      gear: player.gear,
      hint,
      energy: player.stamina,
      ammo: snow.balls[0],
      target: racers.slice(1).some((r) => !r.finishedAt && r.x > player.x),
      remaining: Math.ceil(cutoff - time),
      progress: player.progress,
      spoken:spokenLine(),
      caption:
        hazard && !hazard.clear && clock - last > 0.85
          ? hazard.kind === 'cane'
            ? 'Jump the cane!'
            : `Dodge the ${hazard.kind}!`
          : !down('KeyW', 'ArrowUp')
              ? 'Hold GO or W to run!'
              : '',
      result,
    }
  }
  return { models, racers, step, player, snow, mic, labels: [] as (HTMLSpanElement | null)[] }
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
    slow: 0,
    retreat: 0,
    anchor: new Vector3(),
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
      const slice = Math.min(0.05, pending, state.slow || Infinity)
      hud = session.step(slice * (state.slow > 0 ? 0.4 : 1), input) ?? hud
      state.slow = Math.max(0, state.slow - slice)
      if (session.player.falls !== state.falls) {
        state.falls = session.player.falls
        state.slow = 0.5
        if (!still) state.shake = 0.095
      }
      pending -= slice
    }
    if (hud) {
      state.clock = hud.clock
      state.finished = !!hud.result
      report(hud)
    }
    const r = session.player
    if (!still && session.snow.hits[0] !== state.hit) {
      state.shake = 0.085
      state.hit = session.snow.hits[0]
    }
    const tumbling = !still && state.slow > 0
    state.retreat += ((tumbling ? 1 : 0) - state.retreat) * (1 - Math.exp(-(tumbling ? 14 : 4) * dt))
    state.shake *= Math.exp(-8 * dt)
    focus.current += (r.x - focus.current) * (1 - Math.exp(-8 * dt))
    const zoom = Math.min(1.78, Math.max(1, (1.04 * size.height) / size.width))
    const side = (33 * Math.PI) / 180
    const distance = (5.15 + state.retreat * 1.1) * zoom
    const y = -lane(r, 0)
    const x = focus.current + (r.x - focus.current) * state.retreat
    camera.position.set(
      x - Math.cos(side) * distance,
      (2.15 + state.retreat * 0.78) * zoom + state.shake * Math.sin(r.time * 65),
      y + Math.sin(side) * distance,
    )
    const lead = (1 - state.retreat) / zoom
    camera.lookAt(x + 1.12 * lead, 0.92 + (r.data.qpos[2] - 0.92) * state.retreat, y - 0.42 * lead)
    if (!still && camera instanceof PerspectiveCamera) {
      const sprint = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight')
      camera.fov += ((sprint && r.stamina > 0.02 ? 56 : 48) - camera.fov) * (1 - Math.exp(-dt * 5))
      camera.updateProjectionMatrix()
    }
    // Keep labels in the HUD's React tree. Nested DOM roots can race WebGL teardown.
    camera.updateMatrixWorld()
    session.labels.forEach((el, i) => {
      if (!el) return
      const runner = session.racers[i]
      const a = state.anchor
        .set(runner.x - (i ? 0 : 0.48), runner.meta.z0 + (i ? 0.94 : 1.36), -lane(runner, i))
        .project(camera)
      const coversPlayer=i!==0&&Math.abs(a.x)<.31&&a.y>-.54&&a.y<.2
      el.style.visibility = Math.abs(a.z)<=1&&!coversPlayer?'visible':'hidden'
      el.style.transform = `translate(${((a.x + 1) * size.width) / 2}px,${((1 - a.y) * size.height) / 2}px) translate(-50%,-50%)`
      if (!i) el.style.opacity = String(Math.min(1, Math.max(0, (3 - r.time) * 3)))
    })
  }, -1)
  return (
    <group rotation-x={-Math.PI / 2}>
      <Track racers={session.racers} />
      <Snowplay game={session.snow} still={still} />
      {!still && <Playthings racers={session.racers} />}
      {session.racers.map((r, i) => (
        <Clay
          key={i}
          r={r}
          skin={session.models[i].skin}
          index={i}
          c={team[i]}
          still={still}
          hits={session.snow.hits}
        />
      ))}
    </group>
  )
})
function Heat({ team, finish, restart, recover }: Props & { restart: () => void }) {
  const models = useModels(team)
  const stage = useRef<HTMLDivElement>(null!)
  const [session, setSession] = useState<Session>()
  const [hud, set] = useState<HUD>()
  const [spark,flash]=useState(false)
  const goTime=useRef(0)
  const running = useRef(false),
    complete = useRef(false)
  const report = useCallback(
    (h: HUD) => {
      if(h.clock>=0&&!goTime.current)goTime.current=performance.now()
      running.current = true
      if (h.result) {
        complete.current = true
        finish(h.result)
      } else set(h)
    },
    [finish],
  )
  const input = useRef<Input>({ keys: new Set(), gear: 0 }).current
  function press(code:string){
    if((code==='KeyW'||code==='ArrowUp')&&goTime.current&&performance.now()-goTime.current<350)flash(true)
    input.keys.add(code)
  }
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
  const [soundsReady,loaded]=useState(false)
  useLayoutEffect(()=>{void loadClips('race').then(()=>loaded(true))},[])
  useLayoutEffect(() => {
    if (!models||!soundsReady) return
    const s = setup(models, team)
    current.current = s
    input.gear = best(s.player)
    setSession(s)
    startClock(team[0].id)
    return () => {
      if(!complete.current)s.mic.stop()
    }
  }, [models, input, team,soundsReady])
  useLayoutEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.code === 'KeyF' && e.type === 'keydown' && !e.repeat) return current.current?.snow.toss(0)
      if (e.code === 'KeyR' && e.type === 'keydown' && !e.repeat) return restart()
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
      else if(!e.repeat)press(e.code)
    }
    const clear = () => input.keys.clear()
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
  return (
    <div className="race" ref={stage}>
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
          {session &&
            team.map((c, i) => (
              <span
                key={i}
                className={i ? 'cpu' : 'cpu me'}
                ref={(node) => {
                  session.labels[i] = node
                }}
              >
                {i ? 'CPU ' + c.name : 'YOU'}
              </span>
            ))}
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
          {hud.clock<1&&<Countdown beat={Math.ceil(-hud.clock)}/>}
          {spark&&hud.clock<1&&<div aria-hidden className="start-spark"/>}
          {hud.clock < 0 ? (
            <>
              <div className="caption instructions">
                Hold W / Up to run &middot; A/D steer &middot; Space jumps
                <br />
                Shift sprints &middot; F throws snow &middot; 1/2/3 change gears
                <br />R restarts &middot; M mutes
              </div>
            </>
          ) : (
            <div className="caption">
              {hud.spoken|| (hud.remaining <= 15
                ? `Course closes in ${hud.remaining}s`
                : hud.hint >= 0
                  ? `Press ${hud.hint + 1} for ${hud.world}!`
                  : hud.caption)}
            </div>
          )}
          <div className="gears">
            {team[0].gears.map((g, i) => (
              <button
                key={i}
                className={hud.gear === i ? 'active' : hud.hint === i ? 'suggested' : ''}
                onClick={() => (input.gear = i)}
              >
                {i + 1} {g.label} <small className={g.world}>{g.world}</small>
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
                  press(k)
                }}
                onLostPointerCapture={() => input.keys.delete(k)}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            className="restart"
            onClick={() => {
              if (window.confirm('Start this race over?')) restart()
            }}
          >
            Restart
          </button>
          <button
            className="toss"
            title={!hud.target ? 'No rival ahead' : 'Throw a snowball'}
            disabled={!hud.ammo || !hud.target}
            onClick={() => session?.snow.toss(0)}
          >
            <span className="hotkey">F &middot; </span>Snow x{hud.ammo}
          </button>
        </>
      )}
    </div>
  )
}
export default function Race(props: Props) {
  const [n, set] = useState(0)
  const restart = useRef(() => set((x) => x + 1)).current
  const [ready, begin] = useState(false)
  if (!ready) return <Controls gears={props.team[0].gears} start={() => begin(true)} />
  return <Heat {...props} restart={restart} key={n} />
}
