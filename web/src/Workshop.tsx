import { useEffect, useRef, useState } from 'react'
import { Racer } from './sim.js'
import { api, fixtures, physics, request, sound, speak, silence, RateLimit, type Creature, type Course } from './game'
import type { Art } from './Draw'
import { HatchingToy } from './Toy'
import { Recovery } from './Recovery'
import { voiceFor,callOut,type Voice } from './game'

type Job = { key: string; style: string; world: string; call_id: string }
type Entry = {
  i: number
  t: number
  text: string
  type: string
  job?: Job
  data?: {
    round?: number
    legs?: number
    guesses?: { name: string; confidence: number }[]
    curve?: number[]
    distance?: number
    fall_rate?: number
    kept?: boolean
    frames?: number[][]
    flop?: number[][]
    gears?: { world: string; label: string }[]
  }
}
type Batch = { events: Entry[]; done: boolean; creature: Creature | null }
export type Book = { events: Entry[]; team: Creature[]; id: string; demo: boolean; call?:Voice }
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function retry<T>(signal:AbortSignal, call:()=>Promise<T>) {
  try { return await call() }
  catch (e) {
    if(e instanceof RateLimit)throw e
    signal.throwIfAborted()
    await delay(750)
    signal.throwIfAborted()
    return call()
  }
}

async function train(
  course: Course,
  art: Art,
  live: boolean,
  signal: AbortSignal,
  update: (book: Book) => void,
  legs?: number,
  resume?:Book,
) {
  let book: Book = resume??{ events: [], team: [], id: '', demo: !live }
  const publish = (events: Entry[], team: Creature[] = book.team) => {
    if (signal.aborted) return
    for (const e of events) {
      if(e.type==='guess'&&!book.demo)book.call??=voiceFor(book.id)
      if (e.type === 'roast') speak(e.text)
      if (e.type === 'result') sound(e.data?.kept ? 'confirmation' : 'bong')
    }
    if(team[0]&&!team[0].call)team[0].call=book.call??={}
    if(!book.demo)for(const rival of team.slice(1))rival.call??=voiceFor(rival.name,true)
    book = { ...book, events: [...book.events, ...events], team }
    update(book)
  }
  if (live)
    try {
      const { id } = resume??await retry(signal,()=>request<{ id: string }>(
        api + '/creatures',
        { riddle_id: course.id, doodle: art.doodle, legs },
        signal,
      ))
      book.id = id
      let after = book.events.at(-1)?.i??-1
      const start = performance.now()
      while (!signal.aborted) {
        const batch = await retry(signal,()=>request<Batch>(
          `${api}/creatures/${encodeURIComponent(id)}?after=${after}`,
          undefined,
          signal,
        ))
        const events = batch.events.filter((e) => e.i > after).sort((a, b) => a.i - b.i)
        after = events.at(-1)?.i ?? after
        publish(events, batch.creature ? [{ ...batch.creature, ...art }] : undefined)
        if (batch.done) {
          if (!book.team.length) throw Error('missing creature')
          const rivals = await retry(signal,()=>request<Creature[]>(
            `${api}/rivals?riddle_id=${encodeURIComponent(course.id)}`,
            undefined,
            signal,
          )).catch(()=>[])
          if(signal.aborted)return
          if(rivals.length<3){
            const [, ...backups]=await fixtures(course.id)
            publish([{i:after+1,t:book.events.at(-1)?.t??0,type:'error',text:'Live rivals unavailable. Racing against practice rivals.'}],[book.team[0],...backups])
            return
          }
          publish([], [book.team[0], ...rivals.slice(0, 3)])
          return
        }
        const waiting=performance.now()-start>=150000
        if(waiting&&!book.events.some(e=>e.i===-2))
          publish([{type:'error',i:-2,t:150,text:'Still training. Your racer is safe. I will keep checking.'}])
        await delay(waiting?3000:700)
      }
    } catch (e) {
      if(signal.aborted)return
      if(e instanceof RateLimit || book.team.length || (book.id&&book.events.length)){
        publish([{type:'error',i:-3,t:book.events.at(-1)?.t??0,text:e instanceof RateLimit?e.message:'The coach lost the connection. Check again to keep this racer.'}])
        return
      }
    }
  if (signal.aborted) return
  book = { events: [], team: [], id: 'demo', demo: true }
  publish(
    live ? [{ i: -1, t: 0, type: 'error', text: 'Coach offline. Switching to the recorded workshop.' }] : [],
  )
  const [sample, team] = await Promise.all([request<Batch>('/fixtures/workshop.json'), fixtures(course.id)])
  const player = { ...(course.id === 'ridge' ? team[0] : sample.creature!), ...art, cpu: false }
  team[0] = player
  const start = performance.now()
  for (const e of sample.events) {
    await delay(Math.max(0, e.t * 1300 - (performance.now() - start)))
    if (signal.aborted) return
    if (e.type === 'gears') e.data = { gears: player.gears }
    publish([e], e.type === 'gears' ? team : [player])
  }
}

export function Belt({ c, event }: { c: Creature; event?: Entry }) {
  const ref = useRef<HTMLCanvasElement>(null!)
  useEffect(() => {
    let stop = false,
      timer = 0,
      r: Racer | undefined
    const frames = event?.data?.frames ?? [],
      flop = event?.data?.flop ?? []
    if (event && !frames.length) return
    const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
    physics.then((mj) => {
      if (stop) return
      const rig = (r = new Racer(mj, c))
      const parts = rig.shapes()
      const g = ref.current.getContext('2d')!
      let tick = reduced ? flop.length : 0
      function draw() {
        tick++
        const n = tick % (frames.length + flop.length || 1)
        if (event) {
          const q = n < flop.length ? flop[n] : frames[n - flop.length]
          if (q.length !== rig.data.qpos.length) return
          rig.data.qpos.set(q)
          mj.mj_kinematics(rig.model, rig.data)
          // Kinematics updates bodies; forward also refreshes the geom transforms.
          mj.mj_forward(rig.model, rig.data)
        } else {
          if (tick % 60 === 0) rig.reset()
          rig.update(0.04, { throttle: 1, gear: 0, jump: tick % 30 === 5 })
        }
        const p = rig.data.geom_xpos,
          m = rig.data.geom_xmat
        g.clearRect(0, 0, 300, 144)
        if (event) {
          g.fillStyle = '#25414a'
          g.font = '20px Lilita'
          g.fillText(n < flop.length ? 'First try' : 'Trained', 6, 23)
          g.fillRect(18, 123, 264, 17)
          g.fillStyle = '#8fa6a1'
          for (let i = 0; i < 12; i++) g.fillRect(265 - i * 20 - ((tick * 4) % 20), 126, 8, 10)
        }
        g.lineCap = 'round'
        const scale = (event ? 105 : 92) / Math.max(1.5, rig.meta.z0 * 1.7)
        parts.forEach(({ geom, halfLength, body, kind, radius }, i) => {
          const x = 150 + scale * (p[geom * 3] - rig.x),
            y = 123 - scale * p[geom * 3 + 2]
          const dx = m[geom * 9 + 2] * halfLength * scale,
            dy = m[geom * 9 + 8] * halfLength * scale
          g.strokeStyle = c.colors[body === 1 ? 0 : i % c.colors.length] || '#da6551'
          g.lineWidth = Math.max(10, radius * scale * 2.8)
          g.beginPath()
          g.moveTo(x - dx, y + dy)
          g.lineTo(x + dx + 0.01, y - dy)
          g.stroke()
          if (kind === 'sphere' && body === 1) {
            g.fillStyle = '#fff'
            g.beginPath()
            g.arc(x + 3, y - 4, 6, 0, 7)
            g.fill()
            g.fillStyle = 'black'
            g.beginPath()
            g.arc(x + 6, y - 4, 3, 0, 7)
            g.fill()
          }
        })
      }
      draw()
      if (!reduced) timer = window.setInterval(draw, 40)
    })
    return () => {
      stop = true
      clearInterval(timer)
      r?.dispose()
    }
  }, [c, event])
  return (
    <canvas
      width="300"
      height="144"
      ref={ref}
      aria-label={event ? 'First attempt and trained gait' : 'Victory hop'}
    />
  )
}
function Trial({ entry, result, c, time }: { entry: Entry; result?: Entry; c?: Creature; time: number }) {
  const job = entry.job!,
    data = result?.data,
    curve = data?.curve ?? []
  const max = Math.max(...curve, 1)
  const [binned, bin] = useState(false)
  const [replayed, replay] = useState(false)
  useEffect(() => {
    if (!result || !c || data?.kept || matchMedia('(prefers-reduced-motion:reduce)').matches) return
    const id = setTimeout(() => bin(true), 5600)
    return () => clearTimeout(id)
  }, [result, c])
  return (
    <div
      className={'trial ' + (!result ? 'running' : data?.kept ? 'kept' : replayed ? 'replaying' : 'scrap')}
    >
      <div className="job">
        <b>MODAL JOB</b> {Math.max(0, (result?.t ?? time) - entry.t).toFixed(1)}s
      </div>
      <strong>
        {job.style} / {job.world}
      </strong>
      <code title={job.call_id}>{job.call_id?.slice(-6)}</code>
      {result ? (
        <>
          {binned ? (
            <button
              className="bin"
              onClick={() => {
                bin(false)
                replay(true)
              }}
            >
              Bin &middot; replay
            </button>
          ) : c && data?.frames?.length ? (
            <Belt event={result} c={c} />
          ) : (
            <small>Waiting for the rig...</small>
          )}
          <div className="score">
            <b>RESULT</b> {data?.distance} m &middot; {Math.round((data?.fall_rate ?? 0) * 100)}% falls
          </div>
          <svg className="curve" viewBox="0 0 180 28" aria-label="Distance over training">
            <polyline
              points={curve
                .map((v, i) => `${(i * 180) / (curve.length - 1 || 1)},${26 - (24 * v) / max}`)
                .join(' ')}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            />
          </svg>
          {data?.kept && <b className="ribbon">WINNER</b>}
        </>
      ) : (
        <div className="working">
          Training<span>...</span>
        </div>
      )}
    </div>
  )
}
export function Notebook({ book, art, archive = false }: { book: Book; art: Art; archive?: boolean }) {
  const { events, team } = book
  const [time, set] = useState(0)
  const feed = useRef<HTMLDivElement>(null!)
  const last = events.at(-1)
  useEffect(() => {
    if (!last || archive) return
    const start = Date.now()
    set(last.t)
    feed.current.scrollTop = feed.current.scrollHeight
    const id = setInterval(() => set(last.t + (Date.now() - start) / (book.demo ? 1300 : 1000)), 150)
    return () => clearInterval(id)
  }, [last, archive, book.demo])
  const guess = events.find((e) => e.type === 'guess'),
    roast = events.find((e) => e.type === 'roast')
  const rounds: Entry[][] = []
  for (const e of events) {
    if (e.type === 'modal_job' && rounds.at(-1)?.[0].type === 'modal_job') rounds.at(-1)!.push(e)
    else if (['modal_job', 'decision', 'error'].includes(e.type)) rounds.push([e])
  }
  return (
    <div className="book" ref={feed}>
      <div className="reveal">
        {team[0]&&!archive?<Recovery fallback={<img src={art.doodle} alt="Your drawing"/>}><HatchingToy key={book.id} c={team[0]}/></Recovery>:<img src={art.doodle} alt="Your drawing" />}
        <div>
          <small>THE COACH'S GUESS</small>
          <h2 key={guess?.i}>{guess?.text ?? 'Let me see...'}</h2>
          {guess?.data?.guesses?.map((g) => (
            <span key={g.name}>
              {g.name} {Math.round(g.confidence * 100)}% &nbsp;
            </span>
          ))}
        </div>
        {roast && <p>{roast.text}</p>}
      </div>
      {rounds.map(([e, ...rest]) =>
        e.type === 'modal_job' ? (
          <div className="jobs" key={e.i}>
            {[e, ...rest].map((j) => (
              <Trial
                key={j.i}
                entry={j}
                time={time}
                c={team[0]}
                result={events.find((r) => r.type === 'result' && r.i > j.i && j.job?.key === r.job?.key)}
              />
            ))}
          </div>
        ) : (
          <div key={e.i} className="decision">
            <b>{e.type === 'error' ? 'COACH UPDATE' : `DECISION ${e.data?.round ?? ''}`}</b> {e.text}
          </div>
        ),
      )}
    </div>
  )
}
function Correction({ count, demo, fix }: { count: number; demo: boolean; fix: (legs: number) => void }) {
  const [legs, set] = useState(count)
  const [notice, notify] = useState(false)
  return (
    <div className="correction">
      <span>
        I count {legs} {legs === 1 ? 'leg' : 'legs'}
      </span>
      <button aria-label="One fewer leg" disabled={!legs} onClick={() => set(legs - 1)}>
        -
      </button>
      <button aria-label="One more leg" disabled={legs === 8} onClick={() => set(legs + 1)}>
        +
      </button>
      <button disabled={legs === count} onClick={() => (demo ? notify(true) : fix(legs))}>
        Fix it
      </button>
      {notice && <small>This recording has four legs. Only a live coach can retrain it.</small>}
    </div>
  )
}
export function Workshop({
  course,
  art,
  live,
  ready,
  demo,
}: {
  course: Course
  art: Art
  live: boolean
  ready: (b: Book) => void
  demo: (active:boolean) => void
}) {
  const [book, set] = useState<Book>({ events: [], team: [], id: '', demo: !live })
  const [legs, correct] = useState<number>()
  const [attempt,again]=useState(0)
  const hatched=book.team[0]?.call
  useEffect(()=>{
    if(!hatched)return
    const handle=setTimeout(()=>callOut(hatched),800)
    return ()=>clearTimeout(handle)
  },[hatched])
  const [recorded,record]=useState(false)
  const resume=useRef<Book|undefined>(undefined)
  const count = book.events.find((e) => e.type === 'guess')?.data?.legs
  useEffect(() => {
    const ctrl = new AbortController()
    demo(!live||recorded)
    train(
      course,
      art,
      live&&!recorded,
      ctrl.signal,
      (b) => {
        set(b)
        demo(b.demo)
      },
      legs,
      resume.current,
    ).catch(()=>{if(!ctrl.signal.aborted)set(b=>({...b,events:[...b.events,{type:'error',i:-3,t:0,text:'Cannot load training. Please try again.'}]}))})
    resume.current=undefined
    return () => {
      ctrl.abort()
      silence()
    }
  }, [course, art, live, legs,attempt,recorded])
  const interrupted=book.events.some(e=>e.i===-3||e.i===-2)&&book.team.length<4
  return (
    <section className="paper notebook pinned">
      <header>
        <h1>Coach's notebook</h1>
        {(book.demo || interrupted) && live ? <button onClick={()=>{
          resume.current=interrupted&&book.id&&!book.demo?{...book,events:book.events.filter(e=>e.i>=0)}:undefined
          set(resume.current??{events:[],team:[],id:'',demo:false})
          record(false)
          again(n=>n+1)
        }}>Try live again</button>:<b>{book.demo ? 'Recorded session' : 'Live session'}</b>}
      </header>
      {count != null ? (
        <Correction
          count={book.demo ? count : (legs ?? count)}
          demo={book.demo}
          fix={(n) => {
            set({ events: [], team: [], id: '', demo: false })
            correct(n)
          }}
        />
      ) : (
        legs != null && <b>My mistake! Recounting with {legs} legs...</b>
      )}
      <Notebook book={book} art={art} />
      {book.team.length === 4 ? (
        <footer>
          <strong>Your gears</strong>
          {book.team[0].gears.map((g, i) => (
            <span key={i}>
              {i + 1}. {g.world} / {g.label}
            </span>
          ))}
          <button onClick={() => ready(book)}>Race</button>
        </footer>
      ) : (
        <footer>
          {interrupted?<button onClick={()=>record(true)}>Use recorded session</button>:book.demo ? 'Demo: recorded camel training on sand and ice' : 'Training your creature'}
        </footer>
      )}
    </section>
  )
}
