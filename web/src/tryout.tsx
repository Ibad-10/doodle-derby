// race.html: the race by itself, with every computer animal. ?course=desert|mountain|jungle|candy, ?seed=7, ?racers=1..5, ?shapes, ?stats.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { fixtures, mute, ordinal, request, soundtrack, title, type Creature, type Finish } from './game'
import { COURSES, STARTS } from './course/course.js'
import { chooseCourse } from './course/heat'
import { Recovery } from './Recovery'
import { soon } from './soon'
import './style.css'
import './physical.css'
import './responsive.css'
import './party/party.css'

document.title = `${title} | Race`
const Race = lazy(() => import('./Race')), Podium = soon(async () => ({ default: (await import('./Podium')).Podium }))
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
  // Clay animals first: the recorded lizard is one black scribble and hard to see.
  return [...found.values(), recorded.creature].slice(0, racers)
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
  useEffect(() => { Podium.fetchAhead(); void field().then(setTeam, () => fail(true)) }, [])
  useEffect(() => mute(quiet), [quiet])
  useEffect(() => soundtrack('race'), [quiet])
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
            <Podium team={team} order={result.order} mine={0} world={course.id} seed={course.seed} time={result.time} dnf={result.dnf} labels={labels}
              headline={result.dnf ? 'Out of time!' : `You came ${ordinal[result.place - 1] ?? result.place + 'th'}!`}
              again={restart} choices={[{ name: 'New course', action: () => fresh() }]} />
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
