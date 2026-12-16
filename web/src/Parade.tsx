import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Vector3, type Group } from 'three'
import { fixtures, impact, callOut, voiceFor, type Creature } from './game'
import { Clay, Track, Surface } from './Track'
import { Snowplay, snowplay, lane } from './Snowplay'
import { useModels, type Model } from './Toy'
import './parade.css'
import {colourPicture} from './Crayon'

const bubbles = ['I have legs?', 'Who drew me?', 'Eight feet. No socks.', 'Look, no hands!']
type Props = {
  team: Creature[]
  models: Model[]
  bubble: RefObject<HTMLSpanElement | null>
  sheet: RefObject<HTMLDivElement | null>
  targets: RefObject<{ x: number; y: number; poke: () => void }[]>
  ready: () => void
}

function Runners({ team, models, bubble, sheet, targets, ready }: Props) {
  const racers = useMemo(() => models.map((m) => m.r), [models])
  const game = useMemo(() => snowplay(racers, () => {}), [racers])
  const state = useRef({
    started: false,
    time: 0,
    track: 0,
    x: 0,
    y: 0,
    hover: -1,
    until: 0,
    point: new Vector3(),
    crest: -1,
  })
  const groups = useRef<(Group | null)[]>([])
  const s = state.current
  function poke(i: number) {
    racers[i].push(0.5, 0, 3.6)
    callOut(team[i].call, false, true)
    impact('up', 0.75)
    s.hover = i
    s.until = s.time + 1.65
    if (bubble.current) bubble.current.textContent = bubbles[i]
  }
  useFrame(({ camera, pointer, size }, delta) => {
    if (document.hidden) return
    if (!s.started) {
      s.started = true
      ready()
    }
    const dt = Math.min(delta, 0.06)
    s.time += dt
    if (racers.some((r) => r.finishedAt) || s.track > 34) {
      racers.forEach((r) => r.reset())
      game.hits.fill(-1)
      s.x = s.track = 0
    }
    s.track += dt
    racers.forEach((r, i) => {
      const control = r.autopilot(dt, 0.86 - i * 0.07)
      for (const e of r.update(dt, control)) {
        if (e.type === 'hit') game.hits[i] = r.time + 0.65
      }
    })
    const focus = racers.reduce((a, r) => a + r.x, 0) / racers.length
    s.x += (focus - s.x) * (1 - Math.exp(-3.5 * dt))
    s.y += (pointer.x - s.y) * (1 - Math.exp(-3 * dt))
    const angle = 0.66 + 0.08 * Math.sin(s.time * 0.43) + s.y * 0.07
    camera.position.set(
      s.x + 6.4 * Math.cos(angle),
      2.1 + 0.24 * Math.cos(s.time * 0.62) + pointer.y * 0.2,
      6.4 * Math.sin(angle),
    )
    camera.lookAt(s.x - .94, 1.85, 1.36)
    camera.updateMatrixWorld()
    function project(index: number, offset = 0.46) {
      const r = racers[index]
      const point = s.point.set(r.x, r.data.qpos[2] + offset, -lane(r, index)).project(camera)
      return { x: ((point.x + 1) * size.width) / 2, y: ((1 - point.y) * size.height) / 2 }
    }
    if (bubble.current) {
      const node = bubble.current
      node.hidden = s.time > s.until || s.hover < 0
      if (!node.hidden) {
        const { x, y } = project(s.hover)
        node.style.transform = `translate(${x}px,${y - 15}px) translate(-50%,-100%) rotate(-4deg)`
      }
    }
    const cycle = Math.floor(s.time / 8),
      i = cycle % models.length,
      phase = s.time % 8
    if (sheet.current && s.crest !== cycle) {
      s.crest = cycle
      const paper = sheet.current
      const img = paper.querySelector('img')!
      img.src = team[i].doodle
      img.alt = team[i].name
      paper.classList.remove('drawing')
      void paper.offsetWidth
      paper.classList.add('drawing')
    }
    if (sheet.current && phase > 2 && phase < 3.25) {
      const { x, y } = project(i)
      const card = sheet.current
      card.style.setProperty('--dx', `${x - card.offsetLeft - card.offsetWidth / 2}px`)
      card.style.setProperty('--dy', `${y - card.offsetTop - card.offsetHeight / 2}px`)
    }
    groups.current.forEach((g, j) => {
      if (!g) return
      const target = (targets.current[j] ??= { x: 0, y: 0, poke: () => poke(j) })
      Object.assign(target, project(j, 0))
      const pop = i === j && phase > 3 && phase < 3.55 ? Math.sin(((phase - 3) * Math.PI) / 0.55) : 0
      g.position.z = 0.43 * pop
    })
  }, -1)
  return (
    <group rotation-x={-Math.PI / 2}>
      <Track r={racers[0]} />
      <Surface racers={racers}/>
      <Snowplay game={game} still={false} />
      {models.map(({ r, skin }, i) => (
        <group
          key={i}
          ref={(g) => {
            groups.current[i] = g
          }}
          onClick={(e) => {
            e.stopPropagation()
            poke(i)
          }}
        >
          <Clay exhibition r={r} skin={skin} index={i} c={team[i]} still={false} hits={game.hits} />
        </group>
      ))}
    </group>
  )
}

function Live({ team }: { team: Creature[] }) {
  const models = useModels(team)
  const [shown, ready] = useState(false)
  const [paused, pause] = useState(document.hidden)
  const bubble = useRef<HTMLSpanElement>(null),
    sheet = useRef<HTMLDivElement>(null)
  const snow = useRef<HTMLDivElement>(null)
  const targets = useRef<{ x: number; y: number; poke: () => void }[]>([])
  useEffect(() => {
    const visibility = () => pause(document.hidden)
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [])
  if (!models) return null
  function toss(e: MouseEvent) {
    // A tap through a gap in a thin doodle still counts as a poke.
    const gap = (point: { x: number; y: number }) => Math.hypot(e.clientX - point.x, e.clientY - point.y)
    const near = targets.current.slice().sort((a, b) => gap(a) - gap(b))[0]
    if (near && gap(near) < Math.max(44, innerHeight * 0.1)) {
      near.poke()
      return
    }
    const ball = snow.current
    if (!ball) return
    ball.style.left = e.clientX + 'px'
    ball.style.top = e.clientY + 'px'
    ball.animate(
      [
        {
          transform: `translate(${innerWidth / 2 - e.clientX}px,${innerHeight - e.clientY}px) scale(2.4)`,
          opacity: 1,
        },
        { transform: 'translate(-50%,-50%) scale(.6)', opacity: 1, offset: 0.68 },
        { transform: 'translate(-50%,-50%) scale(2)', opacity: 0 },
      ],
      { duration: 490, easing: 'ease-out' },
    )
    setTimeout(() => {
      if (ball.isConnected) impact('snowball', 0.65)
    }, 225)
  }
  return (
    <div className={'parade' + (shown ? ' running' : '')}>
      <Canvas dpr={1} camera={{ fov: 49 }} frameloop={paused ? 'never' : 'always'} onPointerMissed={toss}>
        <Suspense fallback={null}>
          <Runners
            team={team}
            models={models}
            ready={() => ready(true)}
            bubble={bubble}
            sheet={sheet}
            targets={targets}
          />
        </Suspense>
      </Canvas>
      <div className="flipbook" ref={sheet}>
        <img alt="" />
        <i />
        <strong>Your drawing becomes the racer</strong>
      </div>
      {[false,true].map(right=><button className={'cheerer '+(right?'duck':'dino')} key={String(right)}
        aria-label={right?'Cheer with duck':'Cheer with dinosaur'} onClick={e=>{
          impact('up')
          targets.current[right?1:0]?.poke()
          e.currentTarget.animate([{translate:'0 0'},{translate:'0 -32px'},{translate:'0 0'}],440)
        }}>
        <svg viewBox={right?'825 213 455 457':'0 213 455 457'}>
          <g transform={right?'translate(870 282) scale(-1 1)':'translate(410 282)'}>
            <use className="waver" href="#flag"/>
          </g>
          <use href={right?'#flag-duck':'#flag-dino'}/>
        </svg>
      </button>)}
      <span ref={bubble} className="quip" hidden />
      <div className="snow-pitch" ref={snow} />
    </div>
  )
}
export default function Parade() {
  const [team, set] = useState<Creature[]>()
  useEffect(() => {
    let active = true
    void fixtures('lake')
      .then(async(rivals) => {
        const racers=await Promise.all(rivals.slice(0,4).map(async c=>({...c,doodle:await colourPicture(c).catch(()=>c.doodle),skin_url:c.skin_url??`/fixtures/skins/${c.name.toLowerCase()}.glb`})))
        if (active) set(racers.map((c) => ({ ...c, call: voiceFor(c.name, true) })))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  return team ? <Live team={team} /> : null
}
