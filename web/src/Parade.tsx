import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { CanvasTexture, Euler, Matrix4, SRGBColorSpace, Vector3, type Group } from 'three'
import { fixtures, impact, callOut, voiceFor, type Creature } from './game'
import { Clay, Track, Playthings } from './Track'
import { lane, lanes, Snowplay, snowplay } from './Snowplay'
import { useModels, type Model } from './Toy'
import './parade.css'
import {colourPicture} from './Crayon'
import { Countdown } from './Countdown'

// Race furniture for the landing race, in the simulator's axes (x forward, y left, z up).
function paint(text: string, w: number, h: number, bg: string, fg: string) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  g.font = `${Math.floor(h * 0.7)}px Lilita, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = h * 0.08
  g.strokeStyle = '#5a3418'
  if (bg === '#00000000') g.strokeText(text, w / 2, h * 0.54)
  g.fillStyle = fg
  g.fillText(text, w / 2, h * 0.54)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}
const basis = (x: number[], y: number[], z: number[]) =>
  new Euler().setFromRotationMatrix(
    new Matrix4().makeBasis(new Vector3(...x), new Vector3(...y), new Vector3(...z)),
  )
const flat = basis([0, -1, 0], [1, 0, 0], [0, 0, 1]),
  upright = basis([0, -1, 0], [0, 0, 1], [-1, 0, 0])
const bulbColors = ['#ff4b55', '#ffd35a', '#3ad07f', '#55b4ff']
function Furniture({ end }: { end: number }) {
  const tex = useMemo(
    () => ({
      finish: paint('FINISH', 512, 96, '#bc2935', '#fff4da'),
      numbers: [1, 2, 3, 4].map((n) => paint(String(n), 128, 128, '#00000000', '#fff4da')),
    }),
    [],
  )
  useEffect(
    () => () => {
      tex.finish.dispose()
      tex.numbers.forEach((t) => t.dispose())
    },
    [tex],
  )
  const across = [...lanes].sort((a, b) => b - a)
  const squares = Array.from({ length: 48 }, (_, k) => ({ x: (k % 2) * 0.26 - 0.13, y: -3.95 + Math.floor(k / 2) * 0.343 + 0.17, dark: (k + Math.floor(k / 2)) % 2 }))
  const arch = (x: number, banner: CanvasTexture, bulbs: boolean) => (
    <group position-x={x}>
      {[-4.35, 4.35].map((y) => (
        <mesh key={y} position={[0, y, 1.5]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.12, 0.14, 3, 12]} />
          <meshStandardMaterial color="#f4ead8" />
        </mesh>
      ))}
      <mesh position={[0, 0, 2.85]} rotation={upright}>
        <planeGeometry args={[8.9, 0.85]} />
        <meshBasicMaterial map={banner} side={2} />
      </mesh>
      {bulbs &&
        Array.from({ length: 14 }, (_, k) => (
          <mesh key={k} position={[-0.05, -4.1 + k * 0.63, 3.33]}>
            <sphereGeometry args={[0.09, 10, 8]} />
            <meshBasicMaterial color={bulbColors[k % 4]} toneMapped={false} />
          </mesh>
        ))}
    </group>
  )
  return (
    <group>
      {squares.map((q, k) => (
        <mesh key={k} position={[q.x, q.y, 0.015]}>
          <planeGeometry args={[0.26, 0.343]} />
          <meshBasicMaterial color={q.dark ? '#162b39' : '#ffffff'} />
        </mesh>
      ))}
      {across.map((y, k) => (
        <mesh key={k} position={[-0.85, y, 0.016]} rotation={flat}>
          <planeGeometry args={[1.2, 1.2]} />
          <meshBasicMaterial map={tex.numbers[k]} transparent depthWrite={false} />
        </mesh>
      ))}
      {[-1.9, 0, 1.9].map((y) => (
        <mesh key={y} position={[end / 2, y, 0.014]}>
          <planeGeometry args={[end + 2, 0.05]} />
          <meshBasicMaterial color="#fff4da" transparent opacity={0.55} />
        </mesh>
      ))}
      {arch(end, tex.finish, true)}
      {squares.map((q, k) => (
        <mesh key={'f' + k} position={[end + q.x, q.y, 0.015]}>
          <planeGeometry args={[0.26, 0.343]} />
          <meshBasicMaterial color={q.dark ? '#162b39' : '#ffffff'} />
        </mesh>
      ))}
    </group>
  )
}

const bubbles = ['I have legs?', 'Who drew me?', 'Eight feet. No socks.', 'Look, no hands!']
type Props = {
  team: Creature[]
  models: Model[]
  bubble: RefObject<HTMLSpanElement | null>
  sheet: RefObject<HTMLDivElement | null>
  targets: RefObject<{ x: number; y: number; poke: () => void }[]>
  ready: () => void
  count:(beat:number)=>void
}

function Runners({ team, models, bubble, sheet, targets, ready, count }: Props) {
  const racers = useMemo(() => models.map((m) => m.r), [models])
  // The same course, hazards, snowballs and computer drivers as a real race. A new game starts each round.
  const [round, again] = useState(0)
  const game = useMemo(() => snowplay(racers, () => {}, true), [racers, round])
  const state = useRef({
    started: false,
    time: 0,
    track: -3,
    beat:-1,
    spread:0,
    over:0,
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
    if (racers.some((r) => r.finishedAt)) s.over += dt
    if (s.over > 2.5 || s.track > 40) {
      racers.forEach((r) => r.reset())
      again((n) => n + 1)
      s.over = 0
      s.x = s.spread = 0
      s.track=-3
    }
    s.track += dt
    const beat=s.track<1?Math.ceil(-s.track):-1
    if(beat!==s.beat){s.beat=beat;count(beat)}
    const back=Math.min(...racers.map(r=>r.x)),front=Math.max(...racers.map(r=>r.x))
    const focus=(back+front)/2
    if (s.track >= 0) {
      game.step(dt)
      racers.forEach((r, i) => {
        if (r.finishedAt) return
        const control = r.autopilot(dt, [0.92, 0.8, 0.7, 0.86][i])
        // Leaders ease off a little, so the pack stays in the picture.
        control.throttle = Math.max(0.35, Math.min(control.throttle, 1 - (r.x - back) * 0.14))
        r.update(dt, control)
      })
    }
    s.x += (focus - s.x) * (1 - Math.exp(-3.5 * dt))
    s.y += (pointer.x - s.y) * (1 - Math.exp(-3 * dt))
    s.spread+=(front-back-s.spread)*(1-Math.exp(-4*dt))
    const angle = 33*Math.PI/180 + s.y * 0.035
    const distance=(9.6+.48*s.spread)*Math.max(1,1.63*size.height/size.width)
    const shift=distance*.24
    const aimX=s.x-shift*Math.sin(angle),aimZ=-shift*Math.cos(angle)
    camera.position.set(
      aimX-distance*Math.cos(angle),
      distance*.42+pointer.y*.12,
      aimZ+distance*Math.sin(angle),
    )
    camera.lookAt(aimX,1.65,aimZ)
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
      <Track racers={racers} exhibition/>
      <Playthings racers={racers} />
      <Snowplay key={round} game={game} still={false} lift />
      <Furniture end={racers[0].finishX} />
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
  const [beat,count]=useState(-1)
  const models = useModels(team)
  const [shown, ready] = useState(false)
  const [paused, pause] = useState(document.hidden)
  const bubble = useRef<HTMLSpanElement>(null),
    sheet = useRef<HTMLDivElement>(null)
  const targets = useRef<{ x: number; y: number; poke: () => void }[]>([])
  useEffect(() => {
    const visibility = () => pause(document.hidden)
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [])
  if (!models) return null
  function tapNear(e: MouseEvent) {
    // A tap through a gap in a thin doodle still counts as a poke.
    const gap = (point: { x: number; y: number }) => Math.hypot(e.clientX - point.x, e.clientY - point.y)
    const near = targets.current.slice().sort((a, b) => gap(a) - gap(b))[0]
    if (near && gap(near) < Math.max(44, innerHeight * 0.1)) {
      near.poke()
      return
    }
  }
  return (
    <div className={'parade' + (shown ? ' running' : '')}>
      <Canvas dpr={1} camera={{ fov: 49 }} frameloop={paused ? 'never' : 'always'} onPointerMissed={tapNear}>
        <Suspense fallback={null}>
          <Runners
            team={team}
            models={models}
            ready={() => ready(true)}
            count={count}
            bubble={bubble}
            sheet={sheet}
            targets={targets}
          />
        </Suspense>
      </Canvas>
      <Countdown beat={beat} silent/>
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
    </div>
  )
}
export default function Parade() {
  const [team, set] = useState<Creature[]>()
  useEffect(() => {
    let active = true
    const tracks = ['village', 'party', 'garden', 'ridge', 'lake', 'peak']
    void fixtures(tracks[Math.floor(Math.random() * tracks.length)])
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
