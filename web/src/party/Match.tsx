// A derby in a room, from the riddle to the champion. The room decides the phase; every screen here has something to do or to watch.
import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ROUNDS, type Player, type Room } from '../../../shared/protocol'
import { mix } from '../course/mix.js'
import { COURSES } from '../course/course.js'
import type { Art } from '../Draw'
import { isMuted, mute, watchMute, request, soundtrack, type Course } from '../game'
import { Face, GuessStage, World } from '../guess/GuessStage'
import type { GuessFeedItem } from '../guess/types'
import { quit, type RoomClient, type Snapshot } from '../room'
import { Recovery } from '../Recovery'
import { useChat } from '../camp/chat'
import { clay, hasClay, lent, picture, useCast, type Cast } from './cast'
import { makeLink } from './link'
import { train, trained, type Training } from './training'
import './derby.css'

const loadDerby = () => import('../Derby')
const Draw = lazy(async () => ({ default: (await import('../Draw')).Draw }))
const Camp = lazy(async () => ({ default: (await import('../camp/Camp')).Camp }))
const Race = lazy(async () => ({ default: (await loadDerby()).Race }))
const Show = lazy(() => import('./Show'))
/** Everything heavy, fetched while people are still in the lobby. */
export function preload() {
  void Promise.all([loadDerby(), import('../Draw'), import('./Show')]).catch(() => {})
  void fetch('/assets/music/race.mp3', { cache: 'force-cache' }).catch(() => {})
}

let riddles: Promise<Course[]> | undefined
function useCourse(id: string, text: string) {
  const [all, set] = useState<Course[]>([])
  useEffect(() => {
    let here = true, again: ReturnType<typeof setTimeout>
    const load = () => void (riddles ??= request<Course[]>('/fixtures/riddles.json')).then(x => { if (here) set(x) }, () => { riddles = undefined; if (here) again = setTimeout(load, 1500) })
    load()
    return () => { here = false; clearTimeout(again) }
  }, [])
  return useMemo((): Course => ({ track: [], ...all.find(c => c.id === id), id, text }), [all, id, text])
}
/** The world of a round: snow and ice, or sand and mud. The same on every phone. */
export function worldOf(course: Course): 'desert' | 'mountain' {
  const cold = course.track.reduce((sum, [ground, metres]) => sum + (ground === 'snow' || ground === 'ice' ? metres : -metres), 0)
  return cold > 0 ? 'mountain' : 'desert'
}

type Props = {
  client: RoomClient; snapshot: Snapshot; feed: GuessFeedItem[]
  react: (emoji: string) => void; guess: (text: string) => void; home: () => void
}
/** Every round starts afresh. */
export default function Match(props: Props) {
  const { phase, round } = props.snapshot.room!
  const quiet = useSyncExternalStore(watchMute, isMuted)
  useEffect(() => soundtrack(phase === 'race' ? 'race' : 'title'), [phase === 'race', quiet])
  useEffect(awake, [])
  return <Suspense fallback={<Back/>}>
    <Round key={round} {...props} corner={<Corner home={props.home} quiet={quiet} hush={mute}/>}/>
  </Suspense>
}
/** The screen stays on while people only watch. */
function awake() {
  let lock: WakeLockSentinel | undefined, over = false
  const ask = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then(x => { if (over) void x.release(); else lock = x }, () => {}) }
  ask()
  document.addEventListener('visibilitychange', ask)
  return () => { over = true; document.removeEventListener('visibilitychange', ask); void lock?.release() }
}

function Corner({ home, quiet, hush }: { home: () => void; quiet: boolean; hush: (on: boolean) => void }) {
  return <>
    <button className="home-button" aria-label="Leave" onClick={() => { if (confirm('Leave this game?')) home() }}><img src="/favicon.svg" alt=""/></button>
    <button className="audio" aria-label={quiet ? 'Unmute' : 'Mute'} onClick={() => hush(!quiet)}>
      <svg width="29" height="29" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        <path d="M3 11h4l7-6v18l-7-6H3Z" fill="currentColor" strokeLinejoin="round"/>
        <path d={quiet ? 'M19 11l6 6m0-6l-6 6' : 'M18 10q4 4 0 8M22 6q8 8 0 16'}/>
      </svg>
    </button>
  </>
}
const Back = ({ mood }: { mood?: string }) => <div className="g-stage r-back" aria-hidden="true"><World mood={mood}/></div>
function Page({ kind, children }: { kind: 'party' | 'draw' | 'workshop' | 'race'; children: ReactNode }) {
  return <div className={'stage r-derby page-' + kind}>{children}</div>
}
/** Who has handed in a drawing. */
function Faces({ players, you }: { players: Player[]; you: string }) {
  return <span className="r-faces" role="img" aria-label={`${players.filter(p => p.drawn).length} of ${players.length} drawings are done`}>
    {players.map((p, i) => <i key={p.id} data-done={p.drawn || undefined} data-you={p.id === you || undefined} data-gone={quit(p) || undefined}><Face seat={i}/></i>)}
  </span>
}
function Clock({ room, now }: { room: Room; now: () => number }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick(n => n + 1), 200)
    return () => clearInterval(id)
  }, [])
  return room.phaseEndsAt === null ? null : <strong className="r-clock" role="timer">{Math.max(0, Math.ceil((room.phaseEndsAt - now()) / 1000))}</strong>
}

function Round({ client, snapshot, feed, react, guess, home, corner }: Props & { corner: ReactNode }) {
  const { room: r, you: id, drawings } = snapshot, room = r!, you = id!, { phase, players } = room
  const me = players.find(p => p.id === you), animal = lent(me?.creatureId)
  const course = useCourse(room.courseId!, room.riddle ?? '')
  const [art, keep] = useState<Art>(), [training, learn] = useState<Training>(), [answer, name] = useState<string>()
  const sent = useRef(false), gaveUp = useRef(false), typed = useRef('')
  const stop = useRef<AbortController>(null)
  const chat = useChat({ id: training?.id ?? '', events: training?.events ?? [], practice: !!training?.id.startsWith('practice-') })
  const now = () => client.now()
  function start(a: Art, resume?: string) {
    keep(a)
    if (!me || !a.strokes?.length) return
    stop.current?.abort()
    stop.current = new AbortController()
    void train(course, a, stop.current.signal, learn, resume)
  }
  useEffect(() => () => stop.current?.abort(), [])

  // Hand in the drawing once it has a name and a trainer, or when time is up.
  useEffect(() => {
    if (!me || me.drawn || phase !== 'draw' || !art?.strokes?.length || sent.current) return
    const give = () => {
      if (sent.current) return
      sent.current = true
      client.send({ t: 'drawn', creatureId: training?.failed ? '' : training?.id ?? '', answer: typed.current.trim(), strokes: art.strokes! })
    }
    if (answer !== undefined && (training?.id || training?.failed)) return give()
    const late = setTimeout(give, Math.max(0, room.phaseEndsAt! + 5000 - now()))
    return () => clearTimeout(late)
  }, [art, answer, training?.id, training?.failed, me?.drawn, phase])
  // After a reload: the drawing comes back from the room, and its training goes on.
  useEffect(() => {
    if (me?.drawn && !art && drawings[you]) start(picture(drawings[you]), animal ? undefined : me.creatureId)
  }, [me?.drawn, art, drawings[you]])

  const done = trained(training) && !!me?.drawn && !animal
  useEffect(() => {
    if (!done) return
    const c = training!.creature!, sculpted = hasClay(c)
    client.ready(!sculpted)
    if (!c.id.startsWith('practice-')) void import('../gallery-store').then(({ saveCreature }) => saveCreature(c, { riddle: course.id }))
    if (sculpted) void clay(c.skin_url!).then(bytes => {
      client.ready(true) // or there will be none, and nobody has to wait
      if (bytes) void import('../gallery-store').then(({ addGlb }) => addGlb(c.id, new Blob([bytes], { type: 'model/gltf-binary' })))
    })
  }, [done])
  useEffect(() => {
    if (animal) stop.current?.abort()
    else if (training?.failed && me?.drawn && !gaveUp.current) {
      gaveUp.current = true
      client.send({ t: 'drawn', creatureId: '', answer: '', strokes: [] }) // the room lends an animal
    }
  }, [animal, training?.failed, me?.drawn])

  const cast = useCast(players, room.courseId!, drawings, you, phase !== 'reveal', done ? training!.creature : undefined)
  const kind = animal && animal[0].toUpperCase() + animal.slice(1)
  const note = !kind ? undefined : art?.strokes?.length || drawings[you] ? `Your doodle is still in training. Race this ${kind.toLowerCase()} today!` : `No doodle? This ${kind.toLowerCase()} runs for you!`
  const raced = useRef(false), built = useRef(false), [over, end] = useState(false)
  useEffect(() => {
    if (phase !== 'podium' && phase !== 'champion') return
    const t = setTimeout(() => end(true), raced.current && phase === 'podium' ? 3000 : 0) // the last one over the line deserves a look
    return () => clearTimeout(t)
  }, [phase])

  const faces = <Faces players={players} you={you}/>
  const camp = art?.strokes?.length && me ? <Page kind="workshop">
    <Recovery fallback={<Back/>}><Camp id={training?.id ?? ''} art={art} creature={training?.creature} events={training?.events ?? []} courseId={worldOf(course)}
      practice={!!training?.id.startsWith('practice-')} notice={note} chat={chat}/></Recovery>
    <div className="r-top">{faces}<Clock room={room} now={now}/></div>{corner}
  </Page> : <Gallery drawings={drawings} mine={art} corner={corner} text={me ? note ?? 'The animals are stretching!' : 'You are in for the next round!'}>{faces}</Gallery>

  // The track is built behind the last answer and the camp, so that it is there before GO. It stays in one place in the page until it is over.
  const guessing = phase === 'reveal' && !!room.doodle, ending = (phase === 'podium' || phase === 'champion') && !over
  if (phase === 'race' && cast) raced.current = true
  const track = !!cast && (phase === 'race' || (phase === 'reveal' && (built.current || !guessing || room.doodle!.answer !== undefined)) || (ending && raced.current))
  built.current = track
  return <>
    {track && <Page kind="race"><Live client={client} cast={cast} room={room} course={course} note={note}/>{phase !== 'reveal' && corner}</Page>}
    {(!track || phase === 'reveal') && screen()}
  </>

  function screen() {
    if (phase === 'riddle') return <Page kind="party">
      <main className="g-stage g-menu"><World/><section className="r-riddle">
        <p>Round {room.round} of {ROUNDS}</p><h1>{room.riddle}</h1><Clock room={room} now={now}/>
      </section></main>{corner}
    </Page>
    if (phase === 'draw' && !me?.drawn) {
      if (!art) return <Page kind="draw"><Back/>
        {/* The hints about the ground are for the solo game's own tracks. */}
        <Draw key={room.round} course={{ ...course, track: [], hint: undefined }} clock={{ end: room.phaseEndsAt!, now, faces, first: () => { if (me) client.send({ t: 'stroke' }) } }}
          done={a => { typed.current = a.idea ?? ''; start(a) }}/>{corner}
      </Page>
      if (me && art.strokes?.length && answer === undefined) return <Page kind="party">
        <Naming art={art} until={room.phaseEndsAt! - now()} typed={typed} done={() => name(typed.current)}>{faces}</Naming>{corner}
      </Page>
      return camp
    }
    if (phase === 'reveal' && room.doodle) return <div className="r-derby r-guess" data-left={players.flatMap((p, i) => quit(p) ? [i + 1] : []).join(' ')}>
      <GuessStage room={room} you={you} feed={feed} now={now} onLeave={home} onReact={react} onGuess={guess}/>
    </div>
    if ((phase === 'podium' || phase === 'champion') && cast && over) return <Page kind="party"><Show client={client} snapshot={snapshot} cast={cast} world={worldOf(course)} home={home}/>{corner}</Page>
    return camp
  }
}

function Naming({ art, until, typed, done, children }: { art: Art; until: number; typed: { current: string }; done: () => void; children: ReactNode }) {
  const [text, type] = useState(typed.current)
  typed.current = text
  useEffect(() => {
    const id = setTimeout(done, Math.max(0, until))
    return () => clearTimeout(id)
  }, [])
  return <main className="g-stage g-menu"><World/><section className="r-name">
    <img src={art.doodle} alt="Your drawing"/>
    <form onSubmit={e => { e.preventDefault(); if (text.trim()) done() }}>
      <h1>What is it?</h1>
      <input aria-label="Your animal" autoFocus maxLength={24} value={text} placeholder="A cat? A bus?" autoComplete="off" autoCapitalize="off" enterKeyHint="done"
        onFocus={e => e.target.select()} onChange={e => type(e.target.value)}/>
      <button className="g-gold" disabled={!text.trim()}>That’s it!</button>
      {children}
    </form>
  </section></main>
}

/** For whoever has nothing to train: this round's drawings so far. */
function Gallery({ drawings, mine, text, corner, children }: { drawings: Snapshot['drawings']; mine?: Art; text: string; corner: ReactNode; children: ReactNode }) {
  const pictures = useMemo(() => Object.entries(drawings).map(([id, lines]) => ({ id, src: picture(lines).doodle })), [drawings])
  return <Page kind="party"><main className="g-stage g-menu"><World mood="cheer"/><section className="r-wall">
    <h1>{text}</h1>
    <div>{[...(mine?.strokes?.length ? [{ id: 'mine', src: mine.doodle }] : []), ...pictures].slice(0, 5).map(x => <img key={x.id} src={x.src} alt="A drawing of this round"/>)}</div>
    {children}
  </section></main>{corner}</Page>
}

function Live({ client, cast, room, course, note }: { client: RoomClient; cast: Cast; room: Room; course: Course; note?: string }) {
  const [attempt, again] = useState(0), [ready, show] = useState(false)
  const seed = room.courseSeed ?? 1, world = course.track.length ? worldOf(course) : undefined // not known yet after a reload
  const track = useMemo(() => {
    if (world) try { return mix(world, seed) } catch { return COURSES[world] }
  }, [world, seed])
  const link = useMemo(() => makeLink(client), [attempt])
  const names = useRef(room.players.map(p => p.name)).current
  const recover = useRef(() => again(n => n + 1)).current, shown = useRef(() => show(true)).current
  if (!track) return <Back/>
  // Phones that cannot draw the race at all still race: the host's phone runs their animal.
  if (attempt > 2) return <main className="g-stage g-menu"><World/><section><h1>The picture got stuck</h1><p>Your racer is still running!</p>
    <button className="g-gold" onClick={() => again(0)}>Try again</button></section></main>
  return <><Recovery key={attempt} fallback={<Back/>} onFailure={recover}>
    <Race team={cast.team} course={track} recover={recover} finish={() => {}} room={{ link, names, looks: cast.looks, note, shown }}/>
  </Recovery>
    {!ready && <main className="g-stage r-lineup"><World mood="cheer"/><ol aria-label="Racers">{cast.team.map((c, i) =>
      <li key={i}><img src={c.doodle} alt=""/><b><Face seat={i}/>{i === link.me ? 'You' : names[i]}</b></li>)}</ol></main>}
  </>
}
