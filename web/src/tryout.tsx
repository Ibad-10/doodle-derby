// race.html: the race by itself, with every computer animal. ?course=desert|mountain, ?seed=7, ?racers=1..5, ?shapes, ?stats.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { fixtures, mute, ordinal, request, soundtrack, title, type Creature, type Finish } from './game'
import { COURSES, STARTS } from './course/course.js'
import { chooseCourse } from './course/heat'
import { Recovery } from './Recovery'
import './style.css'
import './physical.css'
import './responsive.css'
import './party/party.css'

document.title = `${title} | Race`
const Race = lazy(() => import('./Race')), Podium = lazy(async () => ({ default: (await import('./Podium')).Podium }))
const query = new URLSearchParams(location.search), racers = Math.min(STARTS.length, Math.max(1, Number(query.get('racers')) || STARTS.length))

/** The recorded player and one of each computer animal, with every gait they know. */
async function field() {
  const [recorded, ...sets] = await Promise.all([request<{ creature: Creature }>('/fixtures/workshop.json'), ...['ridge', 'garden', 'party'].map(fixtures)])
  const found = new Map<string, Creature>()
  for (const c of sets.flat()) {
    const have = found.get(c.name) ?? { ...c, gears: [] }
    for (const g of c.gears) if (!have.gears.some((x) => x.world === g.world)) have.gears.push(g)
    found.set(c.name, have)
  }
  return [recorded.creature, ...found.values()].slice(0, racers)
}
function address(course: string, seed?: number) {
  query.set('course', course)
  if (seed === undefined) query.delete('seed')
  else query.set('seed', String(seed))
  history.replaceState(null, '', '?' + query)
}
function Tryout() {
  const [team, setTeam] = useState<Creature[]>(), [failed, fail] = useState(false)
  const [course, pick] = useState(() => chooseCourse(query, 'desert', undefined, true))
  const [result, end] = useState<Finish>(), [n, again] = useState(0), [quiet, hush] = useState(false)
  useEffect(() => { void field().then(setTeam, () => fail(true)) }, [])
  useEffect(() => mute(quiet), [quiet])
  useEffect(() => soundtrack('race'), [quiet])
  const [shown, show] = useState(0)
  useEffect(() => {
    if (!result) return
    show(0)
    const timer = setInterval(() => show((x) => x + 1), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450)
    return () => clearInterval(timer)
  }, [result])
  const labels = useMemo(() => team?.map((c, i) => (i ? c.name : 'You')), [team])
  function fresh(id = course.id) {
    const next = chooseCourse(new URLSearchParams({ course: id }), 'desert')
    address(id, next.seed)
    pick(next)
    restart()
  }
  const restart = () => { end(undefined); again((x) => x + 1) }
  if (failed) return <section className="paper"><p>The animals got lost on the way.</p><button onClick={() => location.reload()}>Try again</button></section>
  if (!team) return <b className="paper">Calling the animals...</b>
  return (
    <div className={'stage page-' + (result ? 'results' : 'race')}>
      <nav className="tryout">
        <button className="sound" aria-label={quiet ? 'Unmute' : 'Mute'} onClick={() => hush(!quiet)}>
          <svg width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M3 11h4l7-6v18l-7-6H3Z" fill="currentColor" strokeLinejoin="round" />
            <path d={quiet ? 'M19 11l6 6m0-6l-6 6' : 'M18 10q4 4 0 8M22 6q8 8 0 16'} />
          </svg>
        </button>
      </nav>
      <Suspense fallback={<b className="paper">Setting the track...</b>}>
        {result ? (
          <section className="tryout-end" data-result={JSON.stringify(result)}>
            <h1>{result.dnf ? 'Out of time!' : `${ordinal[result.place - 1] ?? result.place + 'th'} in ${result.time.toFixed(1)} s`}</h1>
            <Podium team={team} order={result.order} spotlight={shown > team.length ? result.order.indexOf(0) : -1} shown={shown} labels={labels} frame={{ current: null }} />
            <nav><button onClick={() => fresh()}>New course</button><button onClick={restart}>Race again</button></nav>
          </section>
        ) : (
          <Recovery fallback={<section className="paper"><p>The race stopped.</p><button onClick={() => location.reload()}>Try again</button></section>}>
            <Race key={`${course.id} ${course.seed} ${n}`} team={team} course={course} finish={end} recover={() => location.reload()} />
            <div className="tryout-pick">
              {Object.values(COURSES).map((c) => <button key={c.id} aria-pressed={c.id === course.id} onClick={() => fresh(c.id)}>{c.name}</button>)}
              <button onClick={() => fresh()}>New course</button>
            </div>
          </Recovery>
        )}
      </Suspense>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Tryout />)
