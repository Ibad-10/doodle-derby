import { useEffect, useState } from 'react'
import confetti from 'canvas-confetti'
import { api, ordinal, request, sound, effect, callOut, type Finish } from './game'
import { Belt, Notebook, type Book } from './Workshop'
import { Pile } from './Physical'
import type { Art } from './Draw'

type Review = { why: string[]; tip: string; roast: string }
function localReview(f: Finish, book: Book): Review {
  if(f.dnf)return {why:['The course closed before you reached the ribbon.'],tip:'Try a lower body and wider feet. Hold W or GO to keep moving.',roast:'The cocoa is still warm.'}
  const player = book.team[0]
  const mismatch = f.splits.find((s) => player.gears[s.gear].world !== s.world)
  const slowest = f.splits.reduce((a, b) => (a.seconds > b.seconds ? a : b))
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
      : 'Try a lower belly with wide feet for more grip on the ice.',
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
  demo,
}: {
  book: Book
  art: Art
  f: Finish
  again: () => void
  next: () => void
  demo: () => void
}) {
  const [open, read] = useState(false),
    [review, set] = useState<Review>()
  useEffect(() => {
    const ctrl = new AbortController()
    sound('confirmation')
    callOut(book.team[f.order[0]].call,false,true)
    effect('crowd')
    confetti({
      particleCount: 115,
      spread: 115,
      origin: { y: 0.5 },zIndex:0,
      colors: ['#e83740', '#fcca53', '#159e7b', '#fff4da'],
      disableForReducedMotion: true,
    })
    const fallback = () => {
      if (!ctrl.signal.aborted) {
        demo()
        set(localReview(f, book))
      }
    }
    const { place, time, falls, splits } = f
    if(f.dnf)set(localReview(f,book))
    else if (!book.demo)
      request<Review>(api + '/debrief', { id: book.id, place, time, falls, splits }, ctrl.signal).then(
        set,
        fallback,
      )
    else fallback()
    return () => {
      ctrl.abort()
      confetti.reset()
    }
  }, [book, f])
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
      <section className="paper results pinned">
        <div className="stamp">Race results</div>
        <h1>
          {f.dnf?'DNF / 4th':`You came ${ordinal[f.place - 1]}!`} &nbsp; {f.time.toFixed(2)}s
        </h1>
        <div className="report">
          <div className="podium">
            {[1, 0, 2].map((place) => {
              const index = f.order[place],
                c = book.team[index]
              return (
                <div key={place}>
                  {place === 0 ? (
                    <Belt c={c} />
                  ) : index ? (
                    <i style={{ backgroundColor: c.colors[0] }} />
                  ) : (
                    <img alt="Your racer" src={art.doodle} />
                  )}
                  <strong>{index ? c.name : 'You'}</strong>
                  <b style={{ height: [104, 78, 57][place] }}>{ordinal[place]}</b>
                </div>
              )
            })}
          </div>
          <div className="why">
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
          </div>
        </div>
        <p>{review?.roast}</p>
        <footer>
          <button onClick={again}>Redraw and rematch</button>
          <button onClick={next}>New riddle</button>
          <button onClick={() => read(true)}>Coach's notebook</button>
        </footer>
      </section>
    </>
  )
}
