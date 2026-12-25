import { useEffect, useRef, useState } from 'react'
import { speak } from '../game'
import script from '../lines.json'
import type { Entry } from '../Workshop'

const every = 3400
/** The coach says what he thinks the drawing is, and then what he thinks of it. `aloud`: also with his voice; in a room only its artist may know.
 *  The recorded practice log is about another drawing, so practice gets jokes that fit any. */
export function useChat({ id, events, practice, aloud, paused, heard }: {
  id: string; events: Entry[]; practice: boolean; aloud?: boolean; paused?: boolean; heard?: (lines: string[]) => void
}) {
  const [chat, tell] = useState<string>()
  const latest = useRef({ events, paused, heard })
  latest.current = { events, paused, heard }
  useEffect(() => {
    tell(undefined)
    const said = new Set<string>()
    const jokes = script.race.pace.filter((x) => !x.includes('{guess}')).sort(() => Math.random() - 0.5)
    const timer = setInterval(() => {
      const { events, paused, heard } = latest.current
      if (paused) return
      const name = events.find((e) => e.type === 'guess')?.data?.guesses?.[0]?.name
      const lines = practice ? (events.length ? jokes : []) : [...(name ? [`Is it... a ${name}?`] : []), ...events.filter((e) => e.type === 'roast').map((e) => e.text)]
      const text = lines.find((x) => !said.has(x))
      tell(text)
      if (!text) return
      said.add(text)
      if (aloud && !text.startsWith('Is it... ')) speak(text, 'roast', id)
      heard?.([...said])
    }, every)
    return () => clearInterval(timer)
  }, [id, practice, aloud])
  return chat
}
