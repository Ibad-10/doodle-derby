import { useEffect, useRef, useState } from 'react'
import { Racer } from './sim.js'
import { api, fixtures, request, sound, speak, silence, RateLimit, type Creature, type Course } from './game'
import type { Art } from './Draw'
import { HatchingToy } from './Toy'
import { Recovery } from './Recovery'
import { voiceFor, callOut, warmSpeech, type Voice } from './game'
import { VoiceNote } from './VoiceNote'
import { physics } from './engine'
import { pollClay } from './Sculpture'

type Job = { key: string; style: string; world: string; call_id: string }
type Entry = {
  i: number
  t: number
  text: string
  type: string
  job?: Job
  data?: {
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
  update: (book: Book) => void,
  legs?: number,
  resume?: Book,
) {
  let book: Book = resume ?? { events: [], team: [], id: '', demo: !live }
  const publish = (events: Entry[], team: Creature[] = book.team) => {
    if (signal.aborted) return
    for (const e of events) {
      if (e.type === 'guess' && !book.demo) book.call ??= voiceFor(book.id)
      if (e.type === 'roast' || e.type === 'decision')
        void speak(e.text, e.type === 'roast' ? 'roast' : 'coach')
      if (e.type === 'result') sound(e.data?.kept ? 'confirmation' : 'bong')
    }
    if (team[0] && !team[0].call) team[0].call = book.call ??= {}
    for(const rival of team.slice(1)){
      if(!book.demo)rival.call??=voiceFor(rival.name,true)
      if(/^(camel|penguin|snake|spider)$/i.test(rival.name))rival.skin_url??=`/fixtures/skins/${rival.name.toLowerCase()}.glb`
    }
    book = { ...book, events: [...book.events, ...events], team }
    if (team[0]) team[0].heard = book.events.filter((e) => e.type === 'roast').map((e) => e.text)
    update(book)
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
          request<Batch>(`${api}/creatures/${encodeURIComponent(id)}?after=${after}`, undefined, signal),
        )
        const events = batch.events.filter((e) => e.i > after).sort((a, b) => a.i - b.i)
        after = events.at(-1)?.i ?? after
        publish(events, batch.creature ? [{ ...batch.creature,doodle:art.doodle,colors:batch.creature.colors?.length?batch.creature.colors:art.colors }] : undefined)
        if (batch.done) {
          if (!book.team.length) throw Error('missing creature')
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
      if (e instanceof RateLimit || book.team.length || (book.id && book.events.length)) {
        publish([
          {
            type: 'error',
            i: -3,
            t: book.events.at(-1)?.t ?? 0,
            text:
              e instanceof RateLimit
                ? e.message
                : 'The coach lost the connection. Check again to keep this racer.',
          },
        ])
        return
      }
    }
  if (signal.aborted) return
  book = { events: [], team: [], id: 'demo', demo: true }
  publish(
    live ? [{ i: -1, t: 0, type: 'error', text: 'Coach offline. Switching to the recorded workshop.' }] : [],
  )
  const [sample, team] = await Promise.all([request<Batch>('/fixtures/workshop.json'), fixtures(course.id)])
  const player = { ...(course.id === 'lake' ? sample.creature! : team[0]), ...art, skin_url:undefined,cpu: false }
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
function Trial({
  entry,
  result,
  c,
  time,
  winner,
}: {
  entry: Entry
  result?: Entry
  c?: Creature
  time: number
  winner: boolean
}) {
  const job = entry.job!,
    data = result?.data,
    curve = data?.curve ?? []
  const max = Math.max(...curve, 1)
  const [binned, bin] = useState(false)
  const [replayed, replay] = useState(false)
  useEffect(() => {
    if (!result || !c || winner || matchMedia('(prefers-reduced-motion:reduce)').matches) return
    const id = setTimeout(() => bin(true), 5600)
    return () => clearTimeout(id)
  }, [result, c, winner])
  return (
    <div className={'trial ' + (!result ? 'running' : winner ? 'kept' : replayed ? 'replaying' : 'scrap')}>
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
          {winner && <b className="ribbon">WINNER</b>}
        </>
      ) : (
        <div className="working">
          Training<span>...</span>
        </div>
      )}
    </div>
  )
}
function Coach({ speaking }: { speaking: boolean }) {
  return (
    <svg
      className={'coach ' + (speaking ? 'talking' : '')}
      aria-label="Coach with a whistle"
      viewBox="0 0 90 90"
    >
      <path d="M5 87Q9 55 44 56T85 87" fill="#1c6959" />
      <path d="M25 58L54 82 65 56" stroke="#ffc456" strokeWidth="3" fill="none" />
      <circle cx="43" cy="39" r="29" fill="#f6bc88" />
      <path d="M17 41Q6 45 11 60Q16 75 32 73L44 83Q77 73 72 44Q56 60 44 48Q31 59 17 41" fill="#fff" />
      <path d="M13 29Q12 1 45 3L77 13 63 14 73 29" fill="#ce3441" />
      <circle cx="78" cy="14" r="8" fill="white" />
      <rect x="10" y="21" width="65" height="12" rx="6" fill="#fff" />
      {[32, 55].map((x) => (
        <g key={x}>
          <circle cx={x} cy="41" r="10" stroke="#492c24" strokeWidth="2" fill="#fff5dc" />
          <ellipse cx={x + 1} cy="41" rx="3" ry="5" fill="#322f31" />
        </g>
      ))}
      <ellipse cx="44" cy="49" rx="8" ry="6" fill="#ec7954" />
      <g className="whistle">
        <path d="M44 60L69 56V65H44Z" fill="#e29131" />
        <circle cx="68" cy="63" r="10" fill="#ffc449" stroke="#925127" strokeWidth="2" />
        <rect x="65" y="57" width="7" height="4" rx="1" fill="#793e27" />
      </g>
    </svg>
  )
}
function Containers({ events }: { events: Entry[] }) {
  const jobs = events.filter((e) => e.type === 'modal_job')
  const done = events.filter((e) => e.type === 'result')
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
function Runoff({ jobs, events, winners }: { jobs: Entry[]; events: Entry[]; winners: Map<string, Entry> }) {
  const world = jobs[0].job!.world
  const group = jobs.filter((j) => j.job?.world === world)
  const scores = group.map((j) =>
    events.find((e) => e.type === 'result' && e.job?.key === j.job?.key && e.i > j.i),
  )
  const max = Math.max(...scores.map((e) => e?.data?.distance ?? 0), 0.001)
  const pick = winners.get(world)
  if (!scores.some(Boolean)) return null
  return (
    <div className="runoff">
      <strong>Evidence &middot; {world}</strong>
      <div>
        {group.map((j, i) => {
          const m = scores[i]?.data?.distance
          return (
            <div key={j.i}>
              <span>{j.job?.style}</span>
              <i>
                <b style={{ width: `${(Math.max(0, m ?? 0) / max) * 100}%` }} />
              </i>
              {m == null ? '...' : `${m.toFixed(1)} m`}
            </div>
          )
        })}
      </div>
      {pick && (
        <span>
          <b>
            {scores.every(Boolean) ? 'Coach picks' : 'Leading'}: {pick.job?.style}.
          </b>{' '}
          {pick.data?.distance} m with {Math.round(100 * (pick.data?.fall_rate ?? 0))}% falls.
        </span>
      )}
    </div>
  )
}
export function Notebook({ book, art, archive = false }: { book: Book; art: Art; archive?: boolean }) {
  const { events, team } = book
  const [time, set] = useState(0)
  const feed = useRef<HTMLDivElement>(null!)
  const last = events.at(-1)
  const image = events.find((e) => e.type === 'sculpture')?.data?.image
  const [unveiling, reveal] = useState(false)
  useEffect(() => {
    if (!image || archive) return
    reveal(true)
    const timer = setTimeout(() => reveal(false), 4200)
    return () => clearTimeout(timer)
  }, [image, archive])
  useEffect(() => {
    if (!last || archive) return
    const start = Date.now()
    set(last.t)
    feed.current.scrollTop = unveiling ? 0 : feed.current.scrollHeight
    const id = setInterval(() => set(last.t + (Date.now() - start) / (book.demo ? 1300 : 1000)), 150)
    return () => clearInterval(id)
  }, [last, archive, book.demo, unveiling])
  const guess = events.find((e) => e.type === 'guess'),
    roasts = events.filter((e) => e.type === 'roast')
  const winners = new Map<string, Entry>()
  for (const e of events) if (e.type === 'result' && e.data?.kept && e.job) winners.set(e.job.world, e)
  const rounds: Entry[][] = []
  for (const e of events) {
    if (
      e.type === 'modal_job' &&
      rounds.at(-1)?.[0].type === 'modal_job' &&
      rounds.at(-1)?.[0].job?.world === e.job?.world
    )
      rounds.at(-1)!.push(e)
    else if (['modal_job', 'decision', 'error'].includes(e.type)) rounds.push([e])
  }
  return (
    <>
      <Containers events={events} />
      <div className="book" ref={feed}>
        {image && /^data:image\/(png|webp|jpe?g);base64,/.test(image) && (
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
        )}
        <div className="reveal">
          {team[0] && !archive && !(team[0].skin_url&&image) ? (
            <Recovery fallback={<img src={art.doodle} alt="Your drawing" />}>
              <HatchingToy key={book.id} c={team[0]} />
            </Recovery>
          ) : (
            <img src={art.doodle} alt="Your drawing" />
          )}
          <div>
            <small>THE COACH'S GUESS</small>
            <h2 key={guess?.i}>{guess?.text ?? 'Let me see...'}</h2>
            {guess?.data?.guesses?.map((g) => (
              <span key={g.name}>
                {g.name} {Math.round(g.confidence * 100)}% &nbsp;
              </span>
            ))}
          </div>
          {!!roasts.length && (
            <p>
              {roasts.map((e) => (
                <span key={e.i}>
                  {e.text}
                  <br />
                </span>
              ))}
            </p>
          )}
        </div>
        {rounds.map(([e, ...rest]) =>
          e.type === 'modal_job' ? (
            <section key={e.i}>
              <div className="jobs">
                {[e, ...rest].map((j) => (
                  <Trial
                    key={j.i}
                    entry={j}
                    time={time}
                    winner={winners.get(j.job!.world)?.job?.key === j.job?.key}
                    c={team[0]}
                    result={events.find((r) => r.type === 'result' && r.i > j.i && j.job?.key === r.job?.key)}
                  />
                ))}
              </div>
              <Runoff jobs={[e, ...rest]} events={events} winners={winners} />
            </section>
          ) : (
            <div key={e.i} className="decision">
              <Coach speaking={!archive && e === last} />
              <b>
                {e.type === 'error' ? 'COACH UPDATE' : `DECISION ${e.data?.round ?? ''}`}
                <br />
                {e.type === 'decision' && (e === rounds[0][0] ? 'Theory' : 'Next test')}
              </b>{' '}
              {e.text}
            </div>
          ),
        )}
        {team.length === 4 && new Set(team[0].gears.map((g) => g.label)).size < team[0].gears.length && (
          <p className="tuning">
            Same move, different tuning. Each gear learned its timing and push on its own surface.
          </p>
        )}
      </div>
    </>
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
  demo: (active: boolean) => void
}) {
  const [book, set] = useState<Book>({ events: [], team: [], id: '', demo: !live })
  const [legs, correct] = useState<number>()
  const [attempt, again] = useState(0)
  const hatched = book.team[0]?.call
  const guess = book.team[0]?.name ?? book.events.find((e) => e.type === 'guess')?.data?.guesses?.[0]?.name
  useEffect(() => (guess && !book.demo ? warmSpeech(guess) : undefined), [guess, book.demo])
  useEffect(() => {
    const stops = book.team.map((c) => pollClay(c))
    return () => stops.forEach((stop) => stop?.())
  }, [book.team])
  useEffect(() => {
    if (!hatched) return
    const handle = setTimeout(() => callOut(hatched), 800)
    return () => clearTimeout(handle)
  }, [hatched])
  const [recorded, record] = useState(false)
  const recording = useRef<Blob | undefined>(undefined)
  const resume = useRef<Book | undefined>(undefined)
  const count = book.events.find((e) => e.type === 'guess')?.data?.legs
  useEffect(() => {
    const ctrl = new AbortController()
    demo(!live || recorded)
    train(
      course,
      art,
      live && !recorded,
      ctrl.signal,
      (b) => {
        set(b)
        demo(b.demo)
      },
      legs,
      resume.current,
    ).catch(() => {
      if (!ctrl.signal.aborted)
        set((b) => ({
          ...b,
          events: [
            ...b.events,
            { type: 'error', i: -3, t: 0, text: 'Cannot load training. Please try again.' },
          ],
        }))
    })
    resume.current = undefined
    return () => {
      ctrl.abort()
      silence()
    }
  }, [course, art, live, legs, attempt, recorded])
  const interrupted = book.events.some((e) => e.i === -3 || e.i === -2) && book.team.length < 4
  return (
    <section className="paper notebook pinned">
      <header>
        <h1>Coach's notebook</h1>
        {book.events.length > 0 && (
          <button
            className="poke"
            aria-label="Poke your racer"
            onClick={(e) => {
              callOut(book.call, false, true)
              sound('click')
              if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
                e.currentTarget.animate(
                  [
                    { transform: 'translateY(0)' },
                    { transform: 'translateY(-14px) rotate(-15deg)' },
                    { transform: 'translateY(0)' },
                  ],
                  340,
                )
            }}
          >
            <img alt="" src={art.doodle} />
          </button>
        )}
        {(book.demo || interrupted) && live ? (
          <button
            onClick={() => {
              resume.current =
                interrupted && book.id && !book.demo
                  ? { ...book, events: book.events.filter((e) => e.i >= 0) }
                  : undefined
              set(resume.current ?? { events: [], team: [], id: '', demo: false })
              record(false)
              again((n) => n + 1)
            }}
          >
            Try live again
          </button>
        ) : (
          <b>{book.demo ? 'Recorded session' : 'Live session'}</b>
        )}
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
      <VoiceNote
        keep={(clip) => {
          recording.current = clip
          if (book.call) book.call.recorded = clip
        }}
      />
      {book.team.length === 4 ? (
        <footer>
          <strong>Your gears</strong>
          {book.team[0].gears.map((g, i) => (
            <span key={i}>
              {i + 1}. {g.world} / {g.label}
            </span>
          ))}
          <button
            onClick={() => {
              const call = (book.team[0].call ??= {})
              call.recorded = recording.current
              ready(book)
            }}
          >
            Race
          </button>
        </footer>
      ) : (
        <footer>
          {interrupted ? (
            <button onClick={() => record(true)}>Use recorded session</button>
          ) : book.demo ? (
            'Demo: recorded camel training on sand and ice'
          ) : (
            'Training your creature'
          )}
        </footer>
      )}
    </section>
  )
}
