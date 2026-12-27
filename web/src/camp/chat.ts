import { useEffect, useRef, useState } from 'react'
import { speak, narrating } from '../game'
import script from '../lines.json'
import type { Entry } from '../Workshop'

const every = 3400
const article = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`
/** Long enough to read. A line he is still saying aloud may stay longer, but never past `most`. */
const least = (text: string) => Math.max(every, 1200 + text.length * 60), most = 11000
export type Chat = { text?: string; step: 'guess' | 'roast' | 'done' }
/** The coach says what he thinks the drawing is, and then what he thinks of it. Nothing else happens in the camp until he is done.
 *  `aloud`: also with his voice; in a room only its artist may know.
 *  The recorded practice log is about another drawing, so practice gets jokes that fit any, and no guess. */
export function useChat({ id, events, practice, aloud, paused, heard }: {
  id: string; events: Entry[]; practice: boolean; aloud?: boolean; paused?: boolean; heard?: (lines: string[]) => void
}) {
  const [chat, tell] = useState<Chat>({ step: 'guess' })
  const latest = useRef({ events, paused, heard })
  latest.current = { events, paused, heard }
  useEffect(() => {
    tell({ step: practice ? 'done' : 'guess' })
    const said = new Set<string>()
    const jokes = script.race.pace.filter((x) => !x.includes('{guess}')).sort(() => Math.random() - 0.5)
    let now = '', shown = '', since = performance.now()
    const timer = setInterval(() => {
      const { events, paused, heard } = latest.current
      if (paused || document.hidden) return
      const age = performance.now() - since
      if (now ? age < (now === shown ? 5000 : least(now)) || (aloud && !practice && narrating() && age < most) : practice && age < every) return
      const name = events.find((e) => e.type === 'guess')?.data?.guesses?.[0]?.name
      const guess = name && `Is it... ${article(name)}?`
      const lines = practice ? (events.length ? jokes : []) : [...(guess ? [guess] : []), ...events.filter((e) => e.type === 'roast').map((e) => e.text)]
      const text = lines.find((x) => !said.has(x))
      if (!text && !now) return
      now = text ?? ''
      if (text === guess) shown = now // the percentages need a moment
      since = performance.now()
      tell({ text, step: practice || !text ? 'done' : text === guess ? 'guess' : 'roast' })
      if (!text) return
      said.add(text)
      if (aloud && text !== guess) speak(text, 'roast', id)
      heard?.([...said])
    }, 200)
    return () => clearInterval(timer)
  }, [id, practice, aloud])
  return chat
}
