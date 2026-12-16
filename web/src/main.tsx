import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState } from 'react'
import { api, title, request, sound, mute, effect, soundtrack, type Course, type Finish } from './game'
import type { Book } from './Workshop'
import { Recovery } from './Recovery'
import { Draw, Riddle, type Art } from './Draw'
import { Valley, Logo } from './Valley'
import { Pile } from './Physical'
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
function preloadTrack(retry = false) {
  void loadDerby()
    .then((m) => m.preloadTrack(retry))
    .catch(() => {})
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
  async function example(){
    show('loading')
    try{
      const {sampleDrawing}=await import('./Crayon')
      setArt(await sampleDrawing())
      show('sketch')
    }catch{show('draw')}
  }
  useEffect(()=>{
    if(page!=='sketch'||!art)return
    const timeout=setTimeout(()=>submit(art),2050)
    return ()=>clearTimeout(timeout)
  },[page,art])
  async function play(sample=false) {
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
    if(sample)void example()
    else show('riddle')
  }
  return (
    <div
      className={'stage page-' + page}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) sound('click')
      }}
    >
      <Valley />
      {demo && (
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
      {page === 'title' && <Pile />}
      {page === 'title' && showcase && (
        <Recovery fallback={null}>
          <Suspense fallback={null}>
            <Parade />
          </Suspense>
        </Recovery>
      )}
      {page === 'title' && (
        <main>
          <Logo />
          <div className="intro">
            <p>Draw a creature. Train it. Race it!</p>
            <button className="play" onClick={()=>play()}>
              <i />
              Play
            </button>
            <button className="demo-drawing" onClick={()=>play(true)}>Try a demo drawing</button>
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
            <p>Read the clue and draw a racer in 45 seconds.</p>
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
      {page === 'riddle' && <Riddle course={course!} go={() => show('draw')} />}
      {page==='sketch'&&<section className="paper sketch-sample">
        <h1>{course!.text}</h1><div><img src={art!.doodle} alt="Example drawing"/><i/></div>
      </section>}
      {page === 'draw' && <>
        <Draw course={course!} done={submit}/>
        <button className="use-example" onClick={example}>Cannot draw? Use one of ours</button>
      </>}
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
              riddleId={course!.id}
              book={book!}
              art={art!}
              f={result!}
              again={() => show('draw')}
              next={()=>play()}
            />
          )}
        </Suspense>
      </Recovery>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
