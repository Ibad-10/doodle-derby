import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api, fixtures, request, title, type Creature, type Course } from '../game'
import { Workshop, type Book, type Entry } from '../Workshop'
import Race from '../Race'
import { Camp } from './Camp'
import '../style.css'
import '../responsive.css'

const query = new URLSearchParams(location.search)
const mock = api === '/mock' && query.has('live')
const courseId = query.get('course') ?? 'mountain'
const wait = Number(query.get('wait') ?? 25)
const sample = await request<{ creature: Creature; events: Entry[] }>('/fixtures/workshop.json')
const rival = query.has('legs') && (await fixtures('lake')).find(c => c.plan?.legs === Number(query.get('legs')))
const me = rival || sample.creature
const course: Course = { id: 'lake', text: '', track: me.race.meta.track }
const ignore = () => {}
document.title = `Training Camp | ${title}`

function Preview() {
  const [ready, leave] = useState(false)
  const [book, race] = useState<Book>()
  useEffect(() => {
    const timer = window.setTimeout(() => leave(true), wait * 1000)
    return () => clearTimeout(timer)
  }, [])
  if (book) return <Race team={book.team} finish={ignore} recover={ignore} />
  if (mock) return <Workshop course={course} art={me} live demo={ignore} ready={race} />
  return <Camp id={me.id} creature={me} art={me} courseId={courseId} ready={ready}
    compact={query.has('compact')} events={rival ? [] : sample.events} />
}

createRoot(document.getElementById('root')!).render(<Preview />)
