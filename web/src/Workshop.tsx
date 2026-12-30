import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Racer } from './sim.js'
import { api, fixtures, request, RateLimit, type Creature, type Course } from './game'
import type { Art } from './Draw'
import { HatchingToy } from './Toy'
import { Recovery } from './Recovery'
import { voiceFor, loadClips, cancelSpeech, type Voice } from './game'
import { useChat } from './camp/chat'
import { Camp } from './camp/Camp'
import { VoiceNote } from './VoiceNote'
import { Coach } from './camp/Coach'
import { setting } from './camp/replay'
import { physics } from './engine'
import { pollClay } from './Sculpture'
import {saveCreature,addGlb} from './gallery-store'
import {Ledger, training,sculptor} from './Ledger'
import './notebook.css'

export type Job = { key: string; style: string; world: string; call_id: string; round?:number;why?:string;from?:string|null;recipe?:Record<string,unknown> }
export type Entry = {
  i: number
  t: number
  text: string
  type: string
  job?: Job
  data?: {
    ran?:{container:string;region:string;seconds:number}
    image?: string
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
export type Book = { events: Entry[]; team: Creature[]; id: string; demo: boolean; call?: Voice }
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function retry<T>(signal: AbortSignal, call: () => Promise<T>) {
  try {
    return await call()
  } catch (e) {
    if (e instanceof RateLimit) throw e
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
  update: (book: Book, leaving: boolean) => void,
  resume?: Book,
  legs?: number,
) {
  let book: Book = resume ?? { events: [], team: [], id: '', demo: !live }
  let leaving = false
  const publish = (events: Entry[], team: Creature[] = book.team) => {
    if (signal.aborted) return
    for (const e of events) {
      if (e.type === 'guess' && !book.demo) book.call ??= voiceFor(book.id)
    }
    if (team[0] && !team[0].call) team[0].call = book.call ??= {}
    for(const rival of team.slice(1)){
      rival.call??=voiceFor(rival.name,true)
      if(/^(camel|penguin|snake|spider)$/i.test(rival.name))rival.skin_url??=`/fixtures/skins/${rival.name.toLowerCase()}.glb`
    }
    book = { ...book, events: [...book.events, ...events], team }
    update(book, leaving)
  }
  if (live)
    try {
      const { id } =
        resume ??
        (await retry(signal, () =>
          request<{ id: string }>(
            api + '/creatures',
            { riddle_id: course.id, doodle: art.doodle, legs },
            signal,
          ),
        ))
      book.id = id
      let after = book.events.at(-1)?.i ?? -1
      const start = performance.now()
      while (!signal.aborted) {
        const batch = await retry(signal, () =>
          request<Batch>(`${api}/creatures/${encodeURIComponent(id)}?after=${after}`, undefined,
            AbortSignal.any([signal,AbortSignal.timeout(6800)])),
        ).catch(error=>{
          if(error instanceof RateLimit||error?.name!=='TimeoutError')throw error
          return undefined
        })
        if(!batch){
          if(!book.events.some(e=>e.i===-2))publish([{i:-2,type:'error',t:(performance.now()-start)/1000,text:'The coach is slow to answer. I will keep checking, or you can use the recorded session.'}])
          await delay(1000)
          continue
        }
        if(book.events.some(e=>e.i===-2)&&performance.now()-start<150000){
          book={...book,events:book.events.filter(e=>e.i!==-2)}
        }
        const events = batch.events.filter((e) => e.i > after).sort((a, b) => a.i - b.i)
        after = events.at(-1)?.i ?? after
        publish(events, batch.creature ? [{ ...batch.creature,doodle:art.doodle,colors:batch.creature.colors?.length?batch.creature.colors:art.colors }] : undefined)
        if (batch.done) {
          if (!book.team.length) {
            publish([{ type: 'error', i: -5, t: 0, text: 'Training stopped early.' }])
            return
          }
          const rivals = await retry(signal, () =>
            request<Creature[]>(
              `${api}/rivals?riddle_id=${encodeURIComponent(course.id)}`,
              undefined,
              signal,
            ),
          ).catch(() => [])
          if (signal.aborted) return
          if (rivals.length < 3) {
            const [, ...backups] = await fixtures(course.id)
            publish(
              [
                {
                  i: after + 1,
                  t: book.events.at(-1)?.t ?? 0,
                  type: 'error',
                  text: 'Live rivals unavailable. Racing against practice rivals.',
                },
              ],
              [book.team[0], ...backups],
            )
            return
          }
          publish([], [book.team[0], ...rivals.slice(0, 3)])
          return
        }
        const waiting = performance.now() - start >= 150000
        if (waiting && !book.events.some((e) => e.i === -2))
          publish([
            {
              type: 'error',
              i: -2,
              t: 150,
              text: 'Still training. Your racer is safe. I will keep checking.',
            },
          ])
        await delay(waiting ? 3000 : 700)
      }
    } catch (e) {
      if (signal.aborted) return
      publish([{
        type: 'error', i: e instanceof RateLimit ? -4 : -3, t: book.events.at(-1)?.t ?? 0,
        text: e instanceof RateLimit ? e.message : 'The coach lost the connection.',
      }])
      return
    }
  if (signal.aborted) return
  book = { events: [], team: [], id: 'demo', demo: true }
  const [sample, team] = await Promise.all([request<Batch>('/fixtures/workshop.json'), fixtures(course.id)])
  const player = { ...(course.id === 'lake' ? sample.creature! : team[0]), ...art, id:`practice-${Date.now().toString(36)}`,cutout:undefined,skin_url:undefined,cpu: false }
  team[0] = player
  publish([], [player])
  const start = performance.now()
  const end = sample.events.find(e => e.type === 'gears')!.t
  for (const e of sample.events) {
    await delay(Math.max(0, e.t * 1300 - (performance.now() - start)))
    if (signal.aborted) return
    // Keep the practice log, but never attach the recorded lizard's poses to a new drawing.
    if (e.type === 'result' && e.data) {
      delete e.data.frames
      delete e.data.flop
    }
    if (e.type === 'gears') e.data = { gears: player.gears }
    leaving = e.t >= end - 1.5
    publish([e], e.type === 'gears' ? team : book.team)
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
      function drawPose(sequence: number[][], first = false) {
        if (event) {
          const q = sequence[tick % sequence.length]
          if (!q) return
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
          g.font = '32px Lilita'
          g.fillText(first ? 'First try' : 'Trained', 6, 30)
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
      function draw() {
        tick++
        drawPose(flop.length ? flop : frames, !!flop.length)
        if (flop.length) {
          g.save()
          g.translate(300, 0)
          drawPose(frames)
          g.restore()
        }
      }
      draw()
      if (!reduced)
        timer = window.setInterval(() => {
          if (!document.hidden) draw()
        }, 60)
    })
    return () => {
      stop = true
      clearInterval(timer)
      r?.dispose()
    }
  }, [c, event])
  return (
    <canvas
      width={event?.data?.flop?.length ? 600 : 300}
      height="144"
      ref={ref}
      aria-label={event ? 'First attempt and trained gait' : 'Victory hop'}
    />
  )
}
function Containers({ events }: { events: Entry[] }) {
  const jobs = events.filter((e) => e.type === 'modal_job'&&!sculptor(e))
  const done = events.filter((e) => e.type === 'result'&&!sculptor(e))
  if (!jobs.length) return null
  return (
    <div className="containers">
      <div>
        {jobs.map((e) => {
          const returned = done.some((d) => d.job?.key === e.job?.key && d.i > e.i)
          return (
            <i
              key={e.i}
              title={`${e.job?.style} / ${e.job?.world}: ${returned ? 'returned' : 'training'}`}
              className={returned ? 'lit' : ''}
            />
          )
        })}
      </div>
      <span>
        {jobs.length} containers &middot; {(168 * done.length).toLocaleString('en-US')} attempts so far
      </span>
    </div>
  )
}
export function Notebook({ book, art, archive = false,children }: { book: Book; art: Art; archive?: boolean;children?:ReactNode }) {
  const { events, team } = book
  const [time, set] = useState(0)
  const data=useMemo(()=>training(events),[events])
  const [selected,select]=useState<number>()
  const focus=data.jobs.find(j=>j.start.i===selected)
  const newest=[...events].reverse().find(e=>e.type==='result'&&e.data?.frames?.length)
  const replay=focus?.result??newest
  const done=team.length===4
  const last = events.at(-1)
  const image = events.find((e) => e.type === 'sculpture')?.data?.image
  const gpu=events.find(e=>e.type==='modal_job'&&sculptor(e))
  const clay=events.find(e=>e.type==='sculpture'||(e.type==='result'&&sculptor(e)))
  useEffect(() => {
    if (!last || archive||done) return
    const start = Date.now()
    set(last.t)
    const id = setInterval(() => set(last.t + (Date.now() - start) / (book.demo ? 1300 : 1000)), 150)
    return () => clearInterval(id)
  }, [last, archive, book.demo,done])
  const guess = events.find((e) => e.type === 'guess'),
    roasts = events.filter((e) => e.type === 'roast')
  const note=[...events].reverse().find(e=>e.type==='error')
  const active=data.rows.length>0
  const showImage=image&&/^data:image\/(png|webp|jpe?g);base64,/.test(image)
  return <>
    {note&&<div className="notice" role="status">{note.text}</div>}
    <div className={'coach-desk'+(active?'':' opening')}>
      <div className="field-notes">
        {active&&<Ledger data={data} time={time} select={i=>select(i===selected?undefined:i)} selected={selected}/>}
        {!active&&<div className="reveal">
          <Coach speaking={!archive}/>
          <div>
            <small>THE COACH'S GUESS</small>
            <h2 key={guess?.i}>{guess?.text ?? 'Let me see...'}</h2>
            {guess?.data?.guesses?.map((g) => (
              <span key={g.name}>{g.name} {Math.round(g.confidence * 100)}% &nbsp;</span>
            ))}
          </div>
          {!!roasts.length&&<p>{roasts.map(e=><span key={e.i}>{e.text}<br/></span>)}</p>}
        </div>}
      </div>
      <aside className="sidelines">
        {gpu&&<b>GPU: sculpting in clay{(!done||clay)&&`, ${Math.max(0,clay?.data?.ran?.seconds??((clay?.t??time)-gpu.t)).toFixed(1)} s`}</b>}
        {showImage&&image ? (
          <section className="unveil">
            <img alt="Your doodle" src={art.doodle} />
            <strong>Your doodle, in clay</strong>
            <figure>
              {team[0]?.skin_url&&!archive?
                <Recovery fallback={<img alt="Clay sculpture" src={image}/>}>
                  <HatchingToy key={book.id} c={team[0]} image={image}/>
                </Recovery>:<img alt="Clay sculpture" src={image}/>}
              <i />
            </figure>
          </section>
        ):team[0] && !archive ? (
            <Recovery fallback={<img src={art.doodle} alt="Your drawing" />}>
              <HatchingToy key={book.id} c={team[0]} />
            </Recovery>
          ) : (
            <img src={art.doodle} alt="Your drawing" />
          )}
        {active&&<div className="coach-says"><Coach speaking={last?.type==='decision'}/><span>{guess?.text}</span></div>}
        {active&&roasts.length>0&&<details><summary>Coach's roast</summary>{roasts.map(e=><p key={e.i}>{e.text}</p>)}</details>}
        {!!replay?.data?.frames?.length&&team[0]&&<div className="comparison">
          <b>{replay.job?.style} / {replay.job?.world}</b><Belt event={replay} c={team[0]}/>
        </div>}
        {focus&&<div className="job-detail">
          <strong>{focus.job.style} / {focus.job.world}</strong>
          <p>{focus.job.why}</p>
          {focus.result?.data?.ran&&<span>{focus.result.data.ran.container} &middot; {focus.result.data.ran.region}</span>}
          <code>{focus.job.call_id}</code>
          {Object.entries(focus.job.recipe??{}).map(([k,v])=><span key={k}>{k}: {String(v)} </span>)}
        </div>}
        {children}
      </aside>
    </div>
    {active&&(done?<div className="training-summary">{data.summary}</div>:<Containers events={events}/>)}
  </>
}

export function Workshop({ course, art, live, ready, demo }: {
  course: Course
  art: Art
  live: boolean
  ready: (b: Book) => void
  demo: (active: boolean) => void
}) {
  const [book, set] = useState<Book>({ events: [], team: [], id: '', demo: !live })
  const [attempt, again] = useState(0)
  const [backup, choose] = useState(false)
  const [departing, depart] = useState(false)
  const [seen, see] = useState('') // the animal whose training was shown
  const [walked, walk] = useState('')
  const resume = useRef<Book | undefined>(undefined)
  const [legs, correct] = useState<number>()
  const [card, open] = useState<'voice' | 'legs'>()
  const recording = useRef<Blob | undefined>(undefined)
  useEffect(() => { void loadClips('race') }, [])
  useEffect(() => {
    const ctrl = new AbortController()
    const update = (b: Book, leaving = false) => {
      if (!ctrl.signal.aborted) {
        set(b)
        depart(leaving)
        demo(b.demo)
      }
    }
    async function start() {
      if (!backup) return train(course, art, live, ctrl.signal, update, resume.current, legs)
      const team = await fixtures(course.id)
      const me = team[0] = { ...team[0], id: `practice-${Date.now().toString(36)}` }
      update({ id: me.id, team, events: [], demo: true })
    }
    void start().catch(() => {
      if (!ctrl.signal.aborted) set(b => ({
        ...b, events: [...b.events, { type: 'error', i: -3, t: 0, text: 'Cannot load training.' }],
      }))
    })
    return () => ctrl.abort()
  }, [course, art, live, attempt, backup, demo, legs])

  useEffect(() => {
    if (book.team.length !== 4) return
    const [me, ...rivals] = book.team
    void saveCreature(me, {
      riddle: course.id,
      guesses: book.events.find(e => e.type === 'guess')?.data?.guesses,
      roast: book.events.find(e => e.type === 'roast')?.text,
    })
    // Share the bounded clay fetch with the race. Neither it nor the walk gates entry.
    for (const rival of rivals) pollClay(rival)
    pollClay(me, bytes => void addGlb(me.id, new Blob([bytes], { type: 'model/gltf-binary' })))
  }, [book, course.id])
  // The race waits only while the player is recording a voice or counting legs.
  useEffect(() => {
    if (book.team.length !== 4 || card || (!book.demo && walked !== book.id)) return
    if (recording.current) (book.team[0].call ??= {}).recorded = recording.current
    ready(book)
  }, [book, card, ready, walked])

  const problem = [...book.events].reverse().find(e => e.i <= -2)?.i
  const notice = problem === -2 ? 'Still warming up!' : problem === -4 ? 'Camp is full right now.' :
    problem === -5 ? "Training didn't work out." : problem === -3 ? 'We lost the coach!' : undefined
  const leaving = !notice && (departing || (book.demo ? book.events.some(e => e.type === 'gears') : book.team.length === 4 && seen === book.id))
  useEffect(() => {
    if (!leaving || book.demo) return
    const timer = setTimeout(() => walk(book.id), 2200) // the walk to the start line
    return () => clearTimeout(timer)
  }, [leaving, book.demo, book.id])
  function retryCamp() {
    resume.current = live && book.id && !book.demo && problem !== -5
      ? { ...book, events: book.events.filter(e => e.i >= 0) } : undefined
    set(resume.current ?? { events: [], team: [], id: '', demo: !live })
    choose(false)
    again(n => n + 1)
  }
  const chat = useChat({ id: book.id, events: book.events, practice: book.demo, aloud: true, paused: !!card,
    heard: lines => { if (book.team[0]) book.team[0].heard = lines } })
  useEffect(() => { if (card) cancelSpeech() }, [card]) // the microphone would hear him
  const count = book.demo ? undefined : legs ?? book.events.find(e => e.type === 'guess')?.data?.legs
  return <><Camp key={attempt} id={book.id} art={art} creature={book.team[0]} events={book.events}
    courseId={setting(course)} practice={book.demo} ready={leaving} notice={notice} chat={chat} trained={() => see(book.id)}
    skip={!book.demo && book.team.length === 4 ? () => { see(book.id); walk(book.id) } : undefined}>
    {notice ? <>
      <button onClick={() => { choose(true); again(n => n + 1) }}>Race a ready-made animal</button>
      {problem !== -4 && <button onClick={retryCamp}>{problem === -2 ? 'Keep trying' : 'Try again'}</button>}
    </> : null}
  </Camp>
  {!notice && !card && <nav className="camp-extras" aria-label="Your animal">
    <button onClick={() => open('voice')}>Give it a voice</button>
    {count != null && <button onClick={() => open('legs')}>{count} {count === 1 ? 'leg' : 'legs'}?</button>}
  </nav>}
  {card && <div className="camp-card paper">
    {card === 'voice' ? <VoiceNote keep={clip => { recording.current = clip }} />
      : <Correction count={count ?? 0} fix={n => { open(undefined); resume.current = undefined; correct(n); set({ events: [], team: [], id: '', demo: false }) }} />}
    <button onClick={() => open(undefined)}>Done</button>
  </div>}
  </>
}

function Correction({ count, fix }: { count: number; fix: (legs: number) => void }) {
  const [legs, set] = useState(count)
  return <div className="correction">
    <span>{legs} {legs === 1 ? 'leg' : 'legs'}</span>
    <button aria-label="One fewer leg" disabled={!legs} onClick={() => set(legs - 1)}>-</button>
    <button aria-label="One more leg" disabled={legs === 8} onClick={() => set(legs + 1)}>+</button>
    <button disabled={legs === count} onClick={() => fix(legs)}>Fix it</button>
  </div>
}
