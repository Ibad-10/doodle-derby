import { useEffect, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import { api, ordinal, request, effect, hushMusic,narrating,silence,solo,speak,podiumLine, type Finish } from './game'
import { Notebook, type Book } from './Workshop'
import { Podium, placeName, reveal } from './Podium'
import { Share } from './party/Share'
import {addResult} from './gallery-store'
import { Pile } from './Physical'
import type { Art } from './Draw'

type Review = { why: string[]; tip: string; roast: string }
type Score = { rank: number; nickname: string; best: number }
type Row = { rank: number; nickname: string; guess: string; time: number; falls: number }
type Board = { player: Score; rows: Row[] }
async function leaders(id: string, riddle: string, f: Finish, signal: AbortSignal): Promise<Board> {
  const player = await request<Score>(api + '/scores', { id, time: f.time, falls: f.falls }, signal)
  const rows = await request<Row[]>(
    api + '/leaderboard?riddle_id=' + encodeURIComponent(riddle),
    undefined,
    signal,
  )
  if (typeof player.nickname !== 'string' || !Number.isInteger(player.rank) || !Array.isArray(rows))
    throw Error('No scores')
  if (!Number.isFinite(player.best)) player.best = f.time
  return {
    player,
    rows: rows
      .filter(
        (row) =>
          row && Number.isFinite(row.time) && Number.isInteger(row.rank) && typeof row.nickname === 'string',
      )
      .slice(0, 10),
  }
}
function Leaderboard({ board }: { board: Board }) {
  const { player, rows } = board
  return (
    <section className="board">
      <h2>Fastest doodles</h2>
      <div className="your-best">
        You: #{player.rank} {player.nickname} &middot; {player.best.toFixed(2)}s
      </div>
      <div className="scores" tabIndex={0} aria-label="Top ten for this riddle">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Guess</th>
              <th>Time</th>
              <th>Falls</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.rank} aria-current={row.nickname === player.nickname && row.rank === player.rank}>
                <td>{row.rank}</td>
                <td>{row.nickname}</td>
                <td>{String(row.guess ?? '')}</td>
                <td>{row.time.toFixed(2)}s</td>
                <td>{Number.isInteger(row.falls) ? row.falls : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
function localReview(f: Finish, book: Book): Review {
  if (f.dnf)
    return {
      why: ['The course closed before you reached the ribbon.'],
      tip: 'Try a lower body and wider feet.',
      roast: 'The cocoa is still warm.',
    }
  const player = book.team[0]
  const mismatch = f.splits.find((s) => player.gears[s.gear].world !== s.world)
  const slowest = f.splits.reduce(
    (a, b) => (a.seconds > b.seconds ? a : b),
    f.splits[0] ?? { world: 'course', seconds: f.time, gear: 0 },
  )
  return {
    why: [
      mismatch
        ? `You left ${mismatch.world} in the ${player.gears[mismatch.gear].world} gear. Try switching earlier.`
        : `You finished each stretch in the right gear.`,
      f.falls
        ? `${f.falls === 1 ? 'One tumble' : f.falls + ' tumbles'} cost you momentum. Try a shorter sprint.`
        : `You stayed upright. The ${slowest.world} took the most time (${slowest.seconds.toFixed(1)}s).`,
    ],
    tip: f.falls
      ? 'Draw shorter legs set farther apart for a steadier landing.'
      : `Save a sprint for the ${slowest.world} stretch.`,
    roast:
      f.place === 1 ? 'Somebody put rocket fuel in the cocoa.' : 'An excellent audition for the sleigh team.',
  }
}
export function Results({
  book,
  art,
  f,
  again,
  next,
  home,
  riddleId,
  gallery,browsing,
}: {
  book: Book
  art: Art
  f: Finish
  again: () => void
  next: () => void
  home: () => void
  riddleId: string
  gallery?:()=>void
  browsing?:boolean
}) {
  const [open, read] = useState(false),
    [review, set] = useState<Review>()
  const party = useRef<HTMLCanvasElement>(null!)
  const frame = useRef<HTMLCanvasElement>(null)
  const [shownCount, revealTo] = useState(0)
  const [board, setBoard] = useState<Board>()
  const [notes, seeNotes] = useState(false)
  const [spotlight,light]=useState(-1)
  const [replay,repeat]=useState(0)
  const shown=useRef(-1)
  const [busy,setBusy]=useState(true)
  useEffect(()=>{
    if(open||browsing||shown.current===replay)return
    shown.current=replay
    setBusy(true)
    let stopped=false
    const burst=confetti.create(party.current,{resize:true})
    const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
    async function conduct(){
      if(!replay){
        speak(podiumLine(f,book.team[0].name),'win',book.team[0].id,true)
        while(!stopped&&narrating())await delay(50)
        await delay(500)
      }
      if(stopped)return
      hushMusic(true)
      const ranks=replay?[f.order.indexOf(0)]:reveal(f.order.length)
      for(const rank of ranks){
        if(stopped)return
        if (!replay) revealTo(ranks.indexOf(rank) + 1)
        light(rank)
        const start=performance.now()
        await solo(book.team[f.order[rank]].call)
        if(stopped)return
        if(!rank&&!replay){
          burst({particleCount:115,spread:115,origin:{y:.5},colors:['#e83740','#fcca53','#159e7b','#fff4da'],disableForReducedMotion:true})
          effect('crowd')
          await delay(1600)
        }
        await delay(Math.max(0,620-(performance.now()-start)))
        if(stopped)return
        light(-1)
        await delay(500)
      }
      if(!stopped){hushMusic(false);setBusy(false)}
    }
    void conduct()
    return ()=>{stopped=true;burst.reset();light(-1);setBusy(false);revealTo(f.order.length);hushMusic(false);silence()}
  },[book,f,open,browsing,replay])
  useEffect(()=>{
    if(!f.dnf)void addResult(book.team[0].id,{track:riddleId,time:f.time,place:f.place})
  },[book,f,riddleId])
  useEffect(() => {
    if (!api || book.demo || f.dnf) return
    const ctrl = new AbortController()
    void leaders(book.id, riddleId, f, ctrl.signal)
      .then(setBoard)
      .catch(() => {})
    return () => ctrl.abort()
  }, [book, f, riddleId])
  useEffect(() => {
    const ctrl = new AbortController()
    const fallback = () => {
      if (!ctrl.signal.aborted) {
        set(localReview(f, book))
      }
    }
    const { place, time, falls, splits } = f
    if (f.dnf) set(localReview(f, book))
    else if (!book.demo)
      request<Review>(
        api + '/debrief',
        { id: book.id, place, time, falls, splits },
        AbortSignal.any([ctrl.signal, AbortSignal.timeout(6000)]),
      ).then((value) => {
        set(value)
      }, fallback)
    else fallback()
    return () => {
      ctrl.abort()
    }
  }, [book, f])
  if(browsing)return null
  if (open)
    return (
      <section className="paper notebook">
        <header>
          <h1>Coach's notebook</h1>
          <button onClick={() => read(false)}>Back to results</button>
        </header>
        <Notebook book={book} art={art} archive />
      </section>
    )
  return (
    <>
      <Pile party />
      <canvas className="pile" ref={party} aria-hidden />
      <section className="paper results pinned">
        <div className="stamp">Race results</div>
        <h1>
          {f.dnf ? 'Course closed' : `You came ${placeName(f.place - 1)}!`} &nbsp; {f.time.toFixed(2)}s
        </h1>
        <div className="report">
          <Podium team={book.team} order={f.order} spotlight={spotlight} frame={frame}
            shown={shownCount} hear={busy?undefined:()=>repeat(n=>n+1)}/>
          <div className="why">
            {board && (
              <button className="switch-board" onClick={() => seeNotes((q) => !q)}>
                {notes ? 'Top ten' : 'Coach notes'}
              </button>
            )}
            {board && !notes ? (
              <Leaderboard board={board} />
            ) : (
              <>
                {review ? (
                  <>
                    <b>Why {ordinal[f.place - 1]}?</b>
                    {review.why.map((text, i) => (
                      <p key={i}>{text}</p>
                    ))}
                    <b>Coach's tip</b>
                    <p>{review.tip}</p>
                  </>
                ) : (
                  'Coach is checking the times...'
                )}
              </>
            )}
          </div>
        </div>
        <p>{review?.roast}</p>
        <footer>
          <button onClick={again}>Redraw and rematch</button>
          <button onClick={next}>New riddle</button>
          <Share frame={frame} count={f.order.length} rank={f.order.indexOf(0)}
            ready={shownCount === f.order.length} doodle={art.doodle} line={review?.roast}/>
          <button onClick={home}>Home</button>
          {!!book.events.length&&<button onClick={() => read(true)}>Coach's notebook</button>}
          {gallery&&<button onClick={gallery}>My creatures</button>}
        </footer>
      </section>
    </>
  )
}
