import { useEffect, useRef, useState } from 'react'
import { api, request, hushMusic,narrating,silence,solo,speak,podiumLine, type Course, type Finish } from './game'
import { Notebook, type Book } from './Workshop'
import { Podium, placeName, reveal } from './Podium'
import { setting } from './camp/replay'
import {addResult} from './gallery-store'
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
      roast: 'My feet took the scenic route.',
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
      f.place === 1 ? 'Those feet deserve a medal.' : 'My crayon wants a victory lap.',
  }
}
export function Results({
  book,
  art,
  f,
  replay: raceAgain,
  preview,
  again,
  next,
  home,
  riddleId,
  track,
  gallery,browsing,
}: {
  book: Book
  art: Art
  f: Finish
  replay: () => void
  preview?: boolean
  again: () => void
  next: () => void
  home: () => void
  riddleId: string
  track: Course['track']
  gallery?:()=>void
  browsing?:boolean
}) {
  const [open, read] = useState(false),
    [review, set] = useState<Review>()
  const [board, setBoard] = useState<Board>()
  const [spotlight,light]=useState(-1)
  const [replay,repeat]=useState(0)
  const shown=useRef(-1)
  useEffect(()=>{
    if(open||browsing||shown.current===replay)return
    shown.current=replay
    let stopped=false
    const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
    async function conduct(){
      if(!replay){
        if(f.dnf||f.place<=4) speak(podiumLine(f,book.team[0].name),'win',book.team[0].id,true)
        while(!stopped&&narrating())await delay(50)
        await delay(500)
      }
      if(stopped)return
      hushMusic(true)
      const ranks=replay?[f.order.indexOf(0)]:reveal(f.order.length)
      for(const rank of ranks){
        if(stopped)return
        light(rank)
        const start=performance.now()
        await solo(book.team[f.order[rank]].call)
        if(stopped)return
        await delay(Math.max(0,620-(performance.now()-start)))
        if(stopped)return
        light(-1)
        await delay(500)
      }
      if(!stopped)hushMusic(false)
    }
    void conduct()
    return ()=>{stopped=true;light(-1);hushMusic(false);silence()}
  },[book,f,open,browsing,replay])
  useEffect(()=>{
    if(!preview&&!f.dnf)void addResult(book.team[0].id,{track:riddleId,time:f.time,place:f.place})
  },[book,f,riddleId,preview])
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
  const me=book.team[0]
  const world=setting({id:riddleId,track})==='snow'?'mountain':'desert'
  const notes=review??localReview(f,book)
  return <Podium team={book.team} order={f.order} mine={0} world={world} time={f.time} dnf={f.dnf}
    headline={f.dnf?'You didn’t finish':<>You came <em>{placeName(f.place-1)}!</em></>}
    again={raceAgain} spotlight={spotlight} line={notes.roast} tip={notes.tip} choices={[
      {name:'New riddle',action:next},
      {name:'Redraw and rematch',action:again},
      {name:"Coach's tips",content:<div className="tips">
        <b>{notes.tip}</b>
        {notes.why.map((text,i)=><p key={i}>{text}</p>)}
        <p>{notes.roast}</p>
      </div>},
      ...(book.events.length?[{name:"Coach's notebook",action:()=>read(true)}]:[]),
      ...(me.call?.generated||me.call?.recorded?[{name:'Hear it again',action:()=>repeat(n=>n+1)}]:[]),
      ...(board?[{name:'Top ten',content:<Leaderboard board={board}/>}]:[]),
      ...(gallery?[{name:'My creatures',action:gallery}]:[]),
      {name:'Home',action:home},
    ]}/>
}
