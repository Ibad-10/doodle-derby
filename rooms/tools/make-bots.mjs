// Writes src/cast.json, the list of bots and courses a room picks from, out of the game's own fixtures.
// Run it again (`npm run bots`) after server/make_fixtures.py adds animals or courses.
// Doodles: Quick, Draw! dataset, Google Creative Lab, CC BY 4.0. The same drawings as the fixtures, found by key.
import fs from 'node:fs'

const fixtures = new URL('../../web/public/fixtures/', import.meta.url)
const read = (name) => JSON.parse(fs.readFileSync(new URL(name, fixtures), 'utf8'))
// Not animals, and not linked to one: a bot's name must not give its doodle away.
const names = ['Biscuit', 'Noodle', 'Pickle', 'Waffle', 'Sprout', 'Button', 'Pudding', 'Bubbles', 'Crumpet', 'Doughnut', 'Wobbles', 'Pebble', 'Turnip', 'Mittens', 'Gizmo', 'Nugget']

const courses = read('riddles.json').map(({ id, texts }) => ({ id, riddles: texts }))
const bots = new Map()
for (const course of courses)
  for (const c of read(`rivals-${course.id}.json`)) {
    const bot = bots.get(c.guess) ?? { answer: c.guess, level: 'easy', key: c.quickdraw_key, color: c.colors[0], ids: {} }
    bot.ids[course.id] = c.id
    bots.set(c.guess, bot)
  }

for (const bot of bots.values()) {
  const url = `https://storage.googleapis.com/quickdraw_dataset/full/simplified/${encodeURIComponent(bot.answer)}.ndjson`
  const text = await (await fetch(url, { headers: { Range: 'bytes=0-600000' } })).text()
  const row = text.split('\n').slice(0, -1).map((line) => JSON.parse(line)).find((r) => r.key_id === bot.key)
  if (!row) throw Error(`doodle ${bot.key} (${bot.answer}) not found`)
  bot.strokes = row.drawing.map(([xs, ys]) => ({
    color: bot.color,
    size: 9,
    points: xs.flatMap((x, i) => [Math.round(40 + x * 1.69), Math.round(40 + ys[i] * 1.69)]),
  }))
  delete bot.color
  console.log(bot.answer, bot.key, row.drawing.length, 'strokes')
}

const line = (x) => '    ' + JSON.stringify(x)
fs.writeFileSync(
  new URL('../src/cast.json', import.meta.url),
  `{\n  "names": ${JSON.stringify(names)},\n  "courses": [\n${courses.map(line).join(',\n')}\n  ],\n  "bots": [\n${[...bots.values()].map(line).join(',\n')}\n  ]\n}\n`,
)
