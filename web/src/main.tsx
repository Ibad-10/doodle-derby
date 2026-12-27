import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState,useSyncExternalStore } from 'react'
import {spokenLine,watchSpeech,silence} from './game'
import { api, title, request, sound, mute, isMuted, watchMute, effect, soundtrack, fixtures,voiceFor,type Creature,type Course, type Finish } from './game'
import type { Book } from './Workshop'
import { Recovery } from './Recovery'
import type { Art } from './Draw'
import { Title } from './party/Title'
import { CourseWorld, requestedWorld } from './course/setting'
import { worldFor } from '../../shared/worlds'
import type { Scene } from './party/fake'
import { saved } from './room'
import { soon } from './soon'
import { today, TURNS } from '../../shared/worlds'
import { accounts, bringsGuests, currentPlayer, restorePlayer, watchPlayer } from './player'
import './draw.css'
import './style.css'
import './physical.css'
import './responsive.css'
import './party/party.css'

document.title = title
if (api) void fetch(api + '/health', { signal: AbortSignal.timeout(30000) }).catch(() => {})
const routes = request<Course[]>('/fixtures/riddles.json')
const query = new URLSearchParams(location.search)
const preview = location.pathname.endsWith('/party.html')
const scene = (preview ? query.get('scene') ?? 'title' : 'title') as Scene
const Draw = lazy(async () => ({ default: (await import('./Draw')).Draw }))
const Riddle = lazy(async () => ({ default: (await import('./Draw')).Riddle }))
const Valley = lazy(async () => ({ default: (await import('./Valley')).Valley }))
const Backdrop = lazy(async () => ({ default: (await import('./camp/Backdrop')).World }))
const Party = lazy(() => import('./party/Party')) // scripted scenes, for looking at screens
const RealParty = lazy(() => import('./party/RealParty'))
const GuessGame = lazy(async () => ({ default: (await import('./guess/GuessGame')).GuessGame }))
const Credits = lazy(async () => ({ default: (await import('./Credits')).Credits }))
const loadDerby = () => import('./Derby')
const Workshop = lazy(async () => ({ default: (await loadDerby()).Workshop }))
const Notebook = lazy(async () => ({ default: (await loadDerby()).Notebook }))
const Race = soon(async () => ({ default: (await loadDerby()).Race }))
const Results = soon(async () => ({ default: (await loadDerby()).Results }))
const stagePreview = location.pathname.endsWith('/stage.html')
const stageScene = stagePreview ? query.get('scene') : null
const stageWorld = stagePreview ? query.get('world') === 'mountain' ? 'mountain' : 'desert' : undefined
const previewWorld = stagePreview || preview ? requestedWorld(query.get('world')) : undefined
const Account = lazy(() => import('./Account'))
void restorePlayer().then(async () => {
  if (bringsGuests()) await (await import('./gallery-store')).bringGuests()
})
const Gallery=lazy(async()=>({default:(await import('./Gallery')).Gallery}))
function preloadTrack(retry = false) {
  void import('./Sculpture').then(({ pollClay }) => fixtures('lake').then(team => {
    for (const c of team) pollClay(c)
  })).catch(() => {})
  void fetch('/assets/music/race.mp3', { cache: 'force-cache' }).catch(() => {})
  Race.fetchAhead()
  Results.fetchAhead()
  void loadDerby()
    .then((m) => m.preloadTrack(retry))
    .catch(() => {})
}
function FinishCaption(){
  const line=useSyncExternalStore(watchSpeech,spokenLine)
  return line?<div className="finish-caption">{line}</div>:null
}
// The page was reloaded in a room: straight back to the same place, which still has the player's name.
const back = !preview && saved((query.get('room') ?? '').toUpperCase()) ? query.get('room')!.toUpperCase() : ''
/** The last race of the day finished on this device. */
function raced(day?: number) {
  try {
    if (day) localStorage.setItem('raced', `${day}`)
    return Number(localStorage.getItem('raced'))
  } catch { return 0 } // private mode
}
function App() {
  const [room, setRoom] = useState(back ? { scene, name: '', code: back } : { scene, name: 'Sprout', code: 'WXYZ' })
  const [page, show] = useState(back ? 'room' : ['title','help','join'].includes(scene) ? 'title' : 'party'),
    [demo, fallback] = useState(!api)
  const quiet = useSyncExternalStore(watchMute, isMuted)
  const [help, explain] = useState(scene === 'help')
  const [course, setCourse] = useState<Course>(),
    [book, setBook] = useState<Book>()
  const [art, setArt] = useState<Art>()
  const [result, setResult] = useState<Finish>()
  const [shelf,openShelf]=useState(false)
  const [shelfError,report]=useState('')
  const [joining, join] = useState(false)
  const player = useSyncExternalStore(watchPlayer, currentPlayer)
  function goHome() {
    silence()
    if (query.has('room')) {
      query.delete('room')
      history.replaceState(null, '', location.pathname)
    }
    show('title')
  }
  function ofToday(all: Course[]): Course {
    const day = today(), c = all.find((r) => r.id === TURNS[day % TURNS.length]) ?? all[0]
    return { ...c, text: c.texts?.[Math.floor(day / TURNS.length) % c.texts.length] ?? c.text, day }
  }
  async function shuffle(what: 'riddle' | 'terrain' | 'today') {
    const all = await routes
    if (what === 'today') return setCourse(ofToday(all))
    const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]
    const where =
      what === 'terrain' ? pick(all.filter((r) => r.id !== course?.id)) : (all.find((r) => r.id === course?.id) ?? all[0])
    const lines = (where.texts ?? [where.text]).filter((line) => line !== course?.text)
    setCourse({ ...where, text: pick(lines) ?? where.text })
  }
  function closeShelf(){openShelf(false);report('')}
  async function raceAgain(c:Creature){
    try{
      const [{listCreatures},all,{restoreClay}]=await Promise.all([import('./gallery-store'),routes,import('./Sculpture')])
      const entry=(await listCreatures()).find(item=>item.creature.id===c.id&&item.creature.doodle===c.doodle)
      const where=all.find(r=>r.id===entry?.extra.riddle)??all.find(r=>JSON.stringify(r.track)===JSON.stringify(c.race.meta.track))??all[0]
      const rivals=await fixtures(where.id)
      const recorded=!api||!entry||c.id==='demo'||c.id.startsWith('practice-')
      const player={...c,call:recorded?undefined:voiceFor(c.id)}
      if(entry?.glb)restoreClay(player,await entry.glb.arrayBuffer())
      const team=[player,...rivals.filter(r=>r.name!==player.name).concat(rivals.filter(r=>r.name===player.name)).slice(0,3)]
      for(const rival of team.slice(1))rival.call=voiceFor(rival.name,true)
      setCourse(where)
      setArt({doodle:c.doodle,colors:c.colors})
      setBook({events:[],team,id:c.id,demo:recorded})
      preloadTrack()
      fallback(recorded)
      closeShelf()
      show('race')
    }catch{report('Could not load this track. Try again in a moment.')}
  }
  useEffect(() => {
    if (!['draw', 'workshop', 'race'].includes(page)) return
    if (!history.state?.derby) history.pushState({ derby: true }, '')
    function back() {
      if (page === 'race') {
        if (window.confirm('Leave this race? Your racer will stay in the notebook.')) {
          show('saved')
          return
        }
      } else if (window.confirm('Go back to the clue? Your current drawing will be lost.')) {
        show('riddle')
        return
      }
      history.pushState({ derby: true }, '')
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [page])
  function recover() {
    console.warn('Track interrupted. Returning to the saved notebook.')
    show('recovery')
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.code === 'KeyM' && !e.repeat && !(e.target instanceof HTMLInputElement)) mute(!isMuted())
      if (e.code === 'Escape') explain(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => { if (page !== 'room') return soundtrack(page) }, [page, quiet]) // a room picks its own
  useEffect(() => {
    if (!stagePreview) return
    if (stageScene === 'room' || stageScene === 'champion') {
      setRoom({scene:stageScene==='room'?'podium':'champion',name:'Marshmallows',code:'WXYZ'})
      show('party')
    } else if (stageScene === 'results' || stageScene === 'dnf') {
      show('loading')
      void import('./stage/preview').then(m=>m.sample(query,stageWorld!)).then(sample=>{
        setBook(sample.book)
        setArt(sample.art)
        setCourse(sample.course)
        setResult(sample.f)
        show('results')
      }).catch(goHome)
    }
  }, [])
  // A cold sculptor needs 25 to 85 s, about as long as drawing takes. Rooms wake it themselves.
  useEffect(() => { if (page === 'draw' && api) void request(api + '/warm', { kind: 'clay' }).catch(() => {}) }, [page])
  useEffect(() => {
    if (page === 'draw' || (page === 'party' && room.scene !== 'guess')) preloadTrack()
  }, [page, room])
  function submit(a:Art){
    setArt(a)
    show('workshop')
  }
  /** From the title: today's race, until it was raced once on this device. After that, and for a new riddle, any other. */
  async function play(fresh = false) {
    effect('bells')
    void import('./Draw')
    show('loading')
    const all = await routes, others = all.filter((r) => r.id !== course?.id), choice = others[Math.floor(Math.random() * others.length)]
    const lines = choice.texts ?? [choice.text]
    setCourse(!fresh && raced() !== today() ? ofToday(all) : { ...choice, text: lines[Math.floor(Math.random() * lines.length)] })
    fallback(!api)
    show('riddle')
  }
  // These bring their own background, sound button and way home.
  if (page === 'guess' || page === 'credits' || page === 'room') return (
    <Recovery fallback={<section className="paper"><p>This page could not load.</p><button onClick={() => location.reload()}>Reload game</button></section>}>
      <Suspense fallback={null}>
        {page === 'room' ? <RealParty name={room.name} code={room.code} home={goHome} ask={() => show('title')}
            opened={code => { query.set('room', code); history.replaceState(null, '', '?room=' + code) }}/> :
          page === 'guess' ? <GuessGame onExit={goHome} onRace={() => void play()}/> : <Credits onBack={goHome}/>}
      </Suspense>
    </Recovery>
  )
  return (
    <CourseWorld value={page === 'party' ? previewWorld : requestedWorld(query.get('course')) ?? previewWorld ?? (course ? worldFor(course.track) : undefined)}>
    <div
      className={'stage page-' + page}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) sound('click')
      }}
    >
      {page !== 'title' && page !== 'results' && <Suspense fallback={null}>{page === 'party' && previewWorld ? <Backdrop/> : <Valley />}</Suspense>}
      {page!=='title'&&page!=='results'&&!shelf&&<button className="home-button" aria-label={title + ' home'} onClick={()=>{
        if(['draw','workshop','race'].includes(page)&&!confirm('Go home and leave this game?'))return
        goHome()
      }}><img src="/favicon.svg" alt="" /></button>}
      {demo && !shelf && !preview && page !== 'party' && page !== 'title' && !accounts && (
        <div className="demo">
          <i /> Practice
        </div>
      )}
      {!shelf && <button className="audio" aria-label={quiet ? 'Unmute' : 'Mute'} onClick={() => mute(!quiet)}>
        <svg
          width="29"
          height="29"
          viewBox="0 0 28 28"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <path d="M3 11h4l7-6v18l-7-6H3Z" fill="currentColor" strokeLinejoin="round" />
          <path d={quiet ? 'M19 11l6 6m0-6l-6 6' : 'M18 10q4 4 0 8M22 6q8 8 0 16'} />
        </svg>
      </button>}
      {page === 'title' && !shelf && <button className="shelf-button" onClick={()=>openShelf(true)}>My creatures</button>}
      {accounts && page === 'title' && !shelf && (
        <button className="account-button" onClick={() => join(true)}>
          {player ? player.name : 'Sign up / Log in'}
        </button>
      )}
      {joining && (
        <Recovery fallback={null}>
          <Suspense fallback={null}>
            <Account close={() => join(false)} />
          </Suspense>
        </Recovery>
      )}
      {page === 'title' && !shelf && (
        <Title play={() => void play()} world={stageWorld} help={() => explain(true)}
          invite={scene === 'join' ? '' : query.get('room')}
          enter={(scene,name,code) => { if (scene === 'guess') return show('guess'); setRoom({scene,name,code}); show(preview ? 'party' : 'room') }}/>)}
      {help && (
        <div className="veil">
          <section className="paper">
            <h1>How to play</h1>
            <p>Draw a racer in 90 seconds. Give it feet or let it slither.</p>
            <p>Playing with friends? Guess their drawings while the racers train.</p>
            <p>On a phone your racer runs by itself. Drag on the left to steer, and tap Jump and Sprint.</p>
            <p>On a keyboard, hold ↑ to run. Steer with ← and →, jump with Space and sprint with Shift.</p>
            <button onClick={() => explain(false)}>Got it</button>
            <button className="link" onClick={() => { explain(false); show('credits') }}>Credits</button>
          </section>
        </div>
      )}
      {page === 'loading' && <b className="paper">Opening the mail...</b>}
      {page==='results'&&!shelf&&<FinishCaption/>}
      <Recovery
        fallback={
          <section className="paper">
            <p>The workshop could not load. Reload to start a new game.</p>
            <button onClick={() => location.reload()}>Reload game</button>
          </section>
        }
      >
        <Suspense fallback={<button onClick={goHome}>Back to title</button>}>
          {page === 'party' && <Party {...room} home={goHome} play={() => void play()}
            retry={() => { query.set('room', ''); show('title') }}/>}
          {page === 'riddle' && <Riddle course={course!} go={() => show('draw')} shuffle={shuffle} />}
          {page === 'draw' && <Draw course={course!} done={submit}/>}
          {page === 'workshop' && (
            <Workshop
              art={art!}
              course={course!}
              live={!!api}
              demo={fallback}
              ready={(b) => {
                setBook(b)
                show('race')
              }}
            />
          )}
          {(page === 'recovery' || page === 'saved') && (
            <section className="paper notebook">
              <header>
                <h1>Coach's notebook</h1>
                <button onClick={() => show('draw')}>Redraw</button>
              </header>
              {page === 'recovery' && (
                <p role="alert">The track stopped responding. Your racer and gears are safe.</p>
              )}
              <Notebook book={book!} art={art!} archive />
              <footer>
                <button
                  onClick={() => {
                    preloadTrack(page === 'recovery')
                    show('race')
                  }}
                >
                  {page === 'saved' ? 'Race' : 'Retry race'}
                </button>
              </footer>
            </section>
          )}
          {page === 'race' && (
            <Recovery fallback={<b className="paper">Returning to the notebook...</b>} onFailure={recover}>
              <Race
                recover={recover}
                team={book!.team}
                day={course?.day}
                finish={(f) => {
                  raced(course?.day)
                  setResult(f)
                  show('results')
                }}
              />
            </Recovery>
          )}
          {page === 'results' && (
            <Results
              gallery={()=>openShelf(true)}
              browsing={shelf}
              riddleId={course!.id}
              track={course!.track}
              day={course!.day}
              book={book!}
              art={art!}
              f={result!}
              preview={stagePreview}
              replay={() => {
                // The preview can show five podium places. Solo Heat has four lanes.
                if (stagePreview && book!.team.length>4) setBook({...book!,team:book!.team.slice(0,4)})
                show('race')
              }}
              again={() => show('draw')}
              next={() => void play(true)}
              home={goHome}
            />
          )}
        </Suspense>
      </Recovery>
      {shelf&&<Recovery fallback={<button onClick={closeShelf}>Gallery unavailable. Go back</button>}>
        <Suspense fallback={<b className="paper">Opening your shelf...</b>}>
          <Gallery close={closeShelf} draw={()=>{closeShelf();void play()}} raceAgain={raceAgain}/>
          {shelfError&&<button className="shelf-error" onClick={()=>report('')}>{shelfError}</button>}
        </Suspense>
      </Recovery>}
    </div>
    </CourseWorld>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
