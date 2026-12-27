import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useModels, type Model } from '../Toy'
import { clayLost, useClay } from '../Sculpture'
import { Recovery } from '../Recovery'
import { physics } from '../engine'
import { sound, type Creature } from '../game'
import type { Art } from '../Draw'
import type { Entry } from '../Workshop'
import type { Chat } from './chat'
import { Coach } from './Coach'
import { rehearsal, replay } from './replay'
import { toy } from './stage.js'
import { valley } from './valley.js'
import './camp.css'

type Props = {
  art: Art
  id: string
  creature?: Creature
  events: Entry[]
  courseId: string
  compact?: boolean
  ready?: boolean
  practice?: boolean
  notice?: string
  chat?: Chat
  trained?: () => void // the player has seen it train
  skip?: () => void // race without waiting for the clay
  children?: ReactNode
}
type Binding = { model: Model; clay: ReturnType<typeof useClay>; mj: Awaited<typeof physics> }
type AnimalProps = { c: Creature; target: RefObject<Binding | null>; sculpted: boolean }

function Bind({ c, model, target, sculpted }: AnimalProps & { model: Model }) {
  const clay = useClay(sculpted && !c.skin_url ? { ...c, skin_url: `/skins/${c.id}.glb` } : c, model.r, true)
  useEffect(() => {
    let active = true
    void physics.then(mj => { if (active) target.current = { model, clay, mj } })
    return () => { active = false; target.current = null }
  }, [model, clay, target])
  return null
}

function Animal(props: AnimalProps) {
  const team = useMemo(() => [props.c], [props.c])
  const model = useModels(team)?.[0]
  return model ? <Bind {...props} model={model} /> : null
}

// A cold sculptor needs up to 85 s. After this long with everything else done, the drawing trains as it is.
const patience = 45
const lines = {
  wake: 'Rise and shine!', run: 'Look at you go!', flop: 'Steady... whoops!',
  walk: 'To the start line!', line: 'Ready to race!',
}

export function Camp(props: Props) {
  return <Session key={props.id} {...props} />
}

function Session(props: Props) {
  const { id, art, events, courseId, creature, compact, ready, notice, chat, skip, children } = props
  const guess = events.find(e => e.type === 'guess')?.data
  const talk = chat?.step ?? 'done'
  const legs = guess?.legs, name = guess?.guesses?.[0]?.name ?? ''
  const desert = courseId !== 'mountain' && courseId !== 'snow'
  const stage = useRef<HTMLCanvasElement>(null!), scenery = useRef<HTMLCanvasElement>(null!)
  const preview = useRef<Binding | null>(null), final = useRef<Binding | null>(null)
  const latest = useRef(props)
  const tap = useRef(-Infinity)
  const [cheers, cheer] = useState(0)
  const [line, say] = useState(lines.wake)
  const [skin, show] = useState('paper')
  const [finished, finish] = useState(false)
  const step = talk === 'done' && skin === 'paper' ? 'clay' : talk === 'done' ? 'train' : talk
  const hurry = step === 'clay' && !!skip
  const sculpted = events.some(e => e.type === 'sculpture')
  const provisional = useMemo(() => legs == null || props.practice || finished ? undefined : rehearsal(art, id, legs, name),
    [art, id, legs, name, props.practice, finished])
  useEffect(() => { latest.current = props }, [props])

  useEffect(() => {
    const canvas = stage.current, host = canvas.parentElement!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let scene: ReturnType<typeof toy> | undefined
    try { scene = toy(canvas) } catch { /* Keep the paper drawing without WebGL. */ }
    let dirty = true
    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight
      if (!w || !h) return
      valley(scenery.current, w, h, compact, courseId)
      const scale = scene?.resize(w, h, compact) ?? Math.min(w / 3, h / 4)
      host.style.setProperty('--toy', `${scale}px`)
      dirty = true
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()
    let raf = 0, last = performance.now(), change = -Infinity, message = ''
    let binding: Binding | null = null, play = replay(0), lastBeat = '', width = 0, waiting = Infinity, told = false, drilled = 0, idled = 0
    function draw(now: number) {
      const dt = Math.min(.08, (now - last) / 1000)
      last = now
      const { practice, events, ready, chat, creature, trained } = latest.current
      const still = reduced.matches, t = now / 1000
      // Keep the moving preview until its replacement has the same skin.
      let next = final.current && (!preview.current?.clay || final.current.clay) ? final.current : preview.current
      // First the coach has his say, then the clay. The puffed drawing is only for when there will be no clay.
      if (creature) waiting = Math.min(waiting, t)
      const over = !!creature && (!creature.skin_url || clayLost(creature) || t - waiting > patience)
      if (!binding && !practice && ((chat && chat.step !== 'done') || !(next?.clay || over))) next = null
      if (binding !== next) {
        const size = next?.model.r.data.qpos.length ?? 0
        if (size !== width) play = replay(width = size)
        if (!binding?.clay || !next?.clay) change = t
        binding = next
        if (next && next === final.current) finish(true)
        binding?.model.r.reset()
        const object = binding?.clay ?? binding?.model.skin
        scene?.fit(object)
        show(scene && object ? binding?.clay ? 'clay' : 'doodle' : 'paper')
        dirty = true
      }
      const age = t - tap.current
      const beat = play(t, practice ? [] : events, ready, still)
      const running = practice && final.current && events.some(e => e.type === 'result')
      if (running && beat.kind === 'wake') beat.kind = 'run'
      const kind = beat.kind
      // One tumble and one good run, or a short look when there is no recording of this body.
      if (binding && (kind === 'flop' || kind === 'run')) drilled += dt
      else if (binding && creature) idled += dt
      const stuck = !binding && over && chat?.step === 'done' && t - waiting > patience + 5 // no body to show at all
      if (!told && !practice && (drilled > 7.2 || idled > 4 || stuck)) { told = true; trained?.() }
      const text = ready ? lines[kind] : age < 1.35 ? 'Go, go, go!' :
        binding?.clay && t-change < 1.7 ? 'You turned to clay!' : lines[kind]
      if (message !== text) { say(text); message = text }
      if (!still || dirty || lastBeat !== kind) {
        const r = binding?.model.r
        if (r && binding && beat.q) {
          r.data.qpos.set(beat.q)
          if (binding === preview.current && beat.rest != null) r.data.qpos[2] += r.meta.z0 - beat.rest
          // Ride-mode clay reads the gait clock as well as the joint transforms.
          Object.assign(r, { k: Math.round(t / .005), phase: t * 12, throttle: 1, downFor: kind === 'flop' ? 1 : 0 })
          binding.mj.mj_normalizeQuat(r.model, r.data.qpos)
          binding.mj.mj_forward(r.model, r.data)
        } else if (r && running && !still && kind !== 'line') {
          if (r.time > 3 || r.x > 3.6) r.reset()
          r.update(dt, { throttle: 1, gear: 0 })
        }
        const wake = kind === 'wake' || (kind === 'walk' && !beat.q && !running)
        const hop = still ? 0 : Math.sin(Math.PI * Math.min(1, Math.min(age,t-change)*2))
        const bounce = wake && !still ? Math.abs(Math.sin(t*4))*.06 : 0
        scene?.draw(r, binding?.clay ?? binding?.model.skin, beat, bounce + hop*.14, 1 + hop*.08 - bounce)
        host.dataset.beat = lastBeat = kind
        dirty = false
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      scene?.dispose()
    }
  }, [courseId, compact, id])

  return <section className={`camp${compact ? ' camp-small' : ''}`} data-skin={skin} data-step={step} aria-label="Training camp">
    <canvas ref={scenery} aria-hidden />
    <canvas ref={stage} aria-label="Your drawing on the treadmill" />
    {provisional && <Recovery key={legs} fallback={null}>
      <Animal c={provisional} target={preview} sculpted={sculpted} />
    </Recovery>}
    {creature && <Recovery fallback={null}>
      <Animal c={creature} target={final} sculpted={sculpted && !props.practice} />
    </Recovery>}
    {skin === 'paper' && <div className="camp-sketch"><img src={art.doodle} alt="Your drawing" /></div>}
    {!compact && <>
      <h1 aria-label="Training Camp">{Array.from('Training Camp', (letter, i) => {
        const n = i - 6
        return <i aria-hidden key={i} data-letter={letter} style={{ transform: `translateY(${n*n*.005}em) rotate(${n*1.6+(i%2?2:-2)}deg)` }}>{letter}</i>
      })}</h1>
      <div className="camp-tip" data-long={(chat?.text?.length ?? 0) > 70 || undefined}><Coach speaking={!!chat} desert={desert} /><span role="status">{notice || (!ready && chat?.text) || (!ready && step === 'guess' ? 'Let me see...' : !ready && step === 'clay' ? 'Now let me squish it into clay!' : line)}</span></div>
      {cheers > 0 && !ready && <div key={cheers} className="camp-hearts" aria-hidden>
        {[-3,-2,-1,1,2,3].map(i => <svg key={i} viewBox="-19 -14 38 30" style={{ left: `${50+i*15}%`, top: `${13*Math.abs(i)}%` }}>
          <path d="M0 13C-33 -5 -10 -20 0 -7C10 -20 33 -5 0 13" stroke="#fff4da" strokeWidth="2" />
        </svg>)}
      </div>}
      {!notice && !ready && !props.practice && skin === 'paper' && !hurry && !!guess?.guesses?.length && <ol className="camp-guess" aria-label="The coach's guesses">
        {guess.guesses.slice(0, 3).map(g => <li key={g.name}>
          <b>{g.name}</b><i><i style={{ width: `${Math.round(g.confidence * 100)}%` }} /></i><span>{Math.round(g.confidence * 100)}%</span>
        </li>)}
      </ol>}
      {!ready && (children || hurry || skin !== 'paper') && <div className="camp-actions">{children ?? (hurry ? <button onClick={skip}>Race now</button> : <button onClick={() => {
        tap.current = performance.now()/1000
        cheer(n => n+1)
        sound('confirmation')
      }}>
        <svg viewBox="0 0 48 48" aria-hidden>
          <g stroke="#602832" strokeWidth="2.4" strokeLinejoin="round" transform="rotate(-16 24 24)">
            <path d="M9 27L12 42Q17 45 21 40L17 26" fill="#197b71"/>
            <path d="M12 17Q24 17 36 7V38Q22 28 12 29" fill="#ffce47"/>
            <rect x="3" y="16" width="14" height="14" rx="5" fill="#ffefc5"/>
            <ellipse cx="36" cy="22" rx="5" ry="16" fill="#ff8755"/>
            <ellipse cx="36" cy="22" rx="2" ry="9" fill="#a63130" stroke="none"/>
          </g>
        </svg>Cheer!
      </button>)}</div>}
    </>}
  </section>
}
