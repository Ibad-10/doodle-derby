import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState,useSyncExternalStore } from 'react'
import {spokenLine,watchSpeech,silence} from './game'
import { api, title, request, sound, mute, effect, soundtrack, fixtures,voiceFor,type Creature,type Course, type Finish } from './game'
import type { Book } from './Workshop'
import { Recovery } from './Recovery'
import { Draw, Riddle, type Art } from './Draw'
import { Valley, Logo } from './Valley'
import { accounts, bringsGuests, currentPlayer, restorePlayer, watchPlayer } from './player'
import './style.css'
import './physical.css'
import './responsive.css'

document.title = title
if (api) void fetch(api + '/health', { signal: AbortSignal.timeout(30000) }).catch(() => {})
const routes = request<Course[]>('/fixtures/riddles.json')
const loadDerby = () => import('./Derby')
const Workshop = lazy(async () => ({ default: (await loadDerby()).Workshop }))
const Notebook = lazy(async () => ({ default: (await loadDerby()).Notebook }))
const Race = lazy(async () => ({ default: (await loadDerby()).Race }))
const Results = lazy(async () => ({ default: (await loadDerby()).Results }))
const Parade = lazy(() => import('./Parade'))
const Account = lazy(() => import('./Account'))
void restorePlayer().then(async () => {
  if (bringsGuests()) await (await import('./gallery-store')).bringGuests()
})
const Gallery=lazy(async()=>({default:(await import('./Gallery')).Gallery}))
function preloadTrack(retry = false) {
  void loadDerby()
    .then((m) => m.preloadTrack(retry))
    .catch(() => {})
}
function FinishCaption(){
  const line=useSyncExternalStore(watchSpeech,spokenLine)
  return line?<div className="finish-caption">{line}</div>:null
}
function App() {
  const [page, show] = useState('title'),
    [demo, fallback] = useState(!api)
  const [quiet, toggle] = useState(false),
    [help, explain] = useState(false)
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
    show('title')
  }
  async function shuffle(what: 'riddle' | 'terrain') {
    const all = await routes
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
      if(!recorded)for(const rival of team.slice(1))rival.call=voiceFor(rival.name,true)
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
      if (e.code === 'KeyM' && !e.repeat) toggle((q) => !q)
      if (e.code === 'Escape') explain(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => mute(quiet), [quiet])
  useEffect(() => soundtrack(page), [page, quiet])
  const [showcase, showParade] = useState(false)
  useEffect(() => {
    if (
      page !== 'title' ||
      matchMedia('(prefers-reduced-motion:reduce),(max-width:680px),(max-height:400px)').matches
    )
      return
    const t = setTimeout(() => showParade(true), 380)
    return () => clearTimeout(t)
  }, [page])
  function submit(a:Art){
    preloadTrack()
    setArt(a)
    show('workshop')
  }
  async function play() {
    effect('bells')
    void loadDerby().catch(() => {})
    show('loading')
    let next: Course | undefined
    if (api)
      next = await request<Course>(api + '/riddle', undefined, AbortSignal.timeout(900)).catch(
        () => undefined,
      )
    const others = (await routes).filter((r) => r.id !== course?.id)
    const choice =
      next?.text && next.text !== course?.text && Array.isArray(next.track)
        ? next
        : others[Math.floor(Math.random() * others.length)]
    const lines = choice === next ? undefined : choice.texts?.filter((line) => line !== course?.text)
    setCourse({
      ...choice,
      text: lines?.length ? lines[Math.floor(Math.random() * lines.length)] : choice.text,
    })
    fallback(!api)
    show('riddle')
  }
  return (
    <div
      className={'stage page-' + page}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) sound('click')
      }}
    >
      <Valley />
      {page!=='title'&&!shelf&&<button className="home-button" aria-label="Doodle Derby home" onClick={()=>{
        if(['draw','workshop','race'].includes(page)&&!confirm('Go home and leave this game?'))return
        goHome()
      }}><img src="/favicon.svg" alt="" /></button>}
      {demo && !shelf && (
        <div className="demo">
          <i /> Demo data
        </div>
      )}
      <button className="audio" aria-label={quiet ? 'Unmute' : 'Mute'} onClick={() => toggle(!quiet)}>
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
      </button>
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
      {page === 'title' && showcase && !shelf && (
        <Recovery fallback={null}>
          <Suspense fallback={null}>
            <Parade />
          </Suspense>
        </Recovery>
      )}
      {page === 'title' && !shelf && (
        <main>
          <Logo />
          <div className="intro">
            <p>Draw a creature. Train it. Race it!</p>
            <button className="play" onClick={play}>
              <i />
              Play
            </button>
            <button className="help" onClick={() => explain(true)}>
              <i>?</i> How to play
            </button>
          </div>
        </main>
      )}
      {help && (
        <div className="veil">
          <section className="paper">
            <h1>How to play</h1>
            <p>Draw a racer in 90 seconds. Tap +30 s if you need more time.</p>
            <p>
              Your coach tests different ways to move.
              <br />
              Each winning gait becomes a gear.
            </p>
            <p>
              Hold W or GO. Change gears to match the ground.
              <br />
              Save a sprint for the finish!
            </p>
            <button onClick={() => explain(false)}>Got it</button>
          </section>
        </div>
      )}
      {page === 'loading' && <b className="paper">Opening the mail...</b>}
      {page==='results'&&!shelf&&<FinishCaption/>}
      {page === 'riddle' && <Riddle course={course!} go={() => show('draw')} shuffle={shuffle} />}
      {page === 'draw' && <Draw course={course!} done={submit}/>}
      <Recovery
        fallback={
          <section className="paper">
            <p>The workshop could not load. Reload to start a new game.</p>
            <button onClick={() => location.reload()}>Reload game</button>
          </section>
        }
      >
        <Suspense fallback={<b className="paper">Opening the workshop...</b>}>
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
                finish={(f) => {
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
              book={book!}
              art={art!}
              f={result!}
              again={() => show('draw')}
              next={play}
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
  )
}
createRoot(document.getElementById('root')!).render(<App />)
