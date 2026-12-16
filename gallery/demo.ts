// Seeds this browser's gallery from the fixtures, then opens it. ?empty shows the guests, ?open=<n> opens a card.
import { createElement as h, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Gallery } from '../web/src/Gallery'
import { saveCreature, addGlb, addResult, listCreatures, removeCreature } from '../web/src/gallery-store'
import type { Creature } from '../web/src/game'
import '../web/src/style.css'

const query = new URLSearchParams(location.search)
const json = <T>(path: string): Promise<T> => fetch(path).then((r) => r.json())

async function seed() {
  for (const old of await listCreatures()) await removeCreature(old.id)
  if (query.has('empty')) return
  type Event = {
    type: string
    text: string
    data?: { guesses?: { name: string; confidence: number }[]; notes?: string }
  }
  const workshop = await json<{ events: Event[]; creature: Creature }>('/fixtures/workshop.json')
  const [lake, ridge, village] = await Promise.all(
    ['lake', 'ridge', 'village'].map((id) => json<Creature[]>(`/fixtures/rivals-${id}.json`)),
  )
  const guess = workshop.events.find((e) => e.type === 'guess')
  const roast = workshop.events.find((e) => e.type === 'roast')?.text
  const list: [Creature, object, string | undefined, [string, number, number][]][] = [
    [
      { ...workshop.creature, id: 'demo-camel', name: 'Lumpy', roasts: roast ? [roast] : [] },
      { riddle: 'lake', guesses: guess?.data?.guesses, notes: guess?.data?.notes },
      'camel',
      [
        ['lake', 21.4, 2],
        ['lake', 18.78, 1],
      ],
    ],
    [
      {
        ...ridge[1],
        id: 'demo-penguin',
        name: 'Waddles',
        roasts: ['Dressed for a wedding, ran like a wardrobe.'],
      },
      { riddle: 'ridge', guess: 'penguin' },
      'penguin',
      [
        ['ridge', 24.1, 3],
        ['peak', 19.9, 1],
      ],
    ],
    [
      {
        ...village[2],
        id: 'demo-spider',
        name: 'Eight Legs',
        roasts: ['Eight legs and still tripped over two of them. Remarkable commitment to chaos.'],
      },
      { riddle: 'village', guess: 'spider' },
      undefined,
      [['village', 27.36, 4]],
    ],
    [
      { ...lake[3], id: 'demo-snake', name: 'Noodle', roasts: [] },
      { riddle: 'lake', guess: 'snake' },
      'snake',
      [],
    ],
    [
      {
        ...lake[1],
        id: 'demo-toy',
        name: 'Puddles',
        roasts: ['A penguin drawn by someone who has heard of penguins.'],
      },
      { riddle: 'lake', guesses: [{ name: 'penguin', confidence: 0.41 }] },
      undefined,
      [['lake', 30.02, 3]],
    ],
  ]
  if (query.has('broken'))
    list.push([
      {
        ...lake[0],
        id: 'demo-broken',
        name: 'Scribble',
        race: { ...lake[0].race, xml: 'not a body' },
        roasts: ['Even the physics gave up.'],
      },
      { guess: 'scribble' },
      undefined,
      [],
    ])
  for (const [c, extra, skin, results] of list.reverse()) {
    await saveCreature(c, extra)
    if (skin) await addGlb(c.id, await fetch(`/fixtures/skins/${skin}.glb`).then((r) => r.blob()))
    for (const [track, time, place] of results) await addResult(c.id, { track, time, place })
    await new Promise((r) => setTimeout(r, 5))
  }
}

function Demo() {
  const [open, setOpen] = useState(true)
  const [log, setLog] = useState('')
  return h(
    'div',
    { style: { padding: 20, color: '#fff4da' } },
    h('button', { onClick: () => setOpen(true) }, 'Open gallery'),
    h('p', { id: 'log' }, log),
    open &&
      h(Gallery, {
        close: () => {
          setOpen(false)
          setLog('closed')
        },
        raceAgain: (c: Creature) => setLog('race again: ' + c.name),
      }),
  )
}

void seed().then(() => createRoot(document.getElementById('root')!).render(h(Demo)))
