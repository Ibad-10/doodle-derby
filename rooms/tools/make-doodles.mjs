// Writes src/doodles.json, the ready-made drawings of Guess the Doodle, from tools/doodles.txt.
// Drawings: Quick, Draw! dataset, Google Creative Lab, CC BY 4.0, simplified and recognized ones only.
//
//   node tools/make-doodles.mjs            build src/doodles.json
//   node tools/make-doodles.mjs look       contact sheets of candidates, to choose from
//   node tools/make-doodles.mjs steps      contact sheets of the chosen ones, step by step
//
// Sheets and downloads go to the system's temp folder. doodles.txt has a line `# kind, level, key key ...` for each
// kind, then one line for each key: the robot's five thoughts with | between. `=` means it is right from there on.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { judge } from '../src/guess.ts'

const here = (name) => new URL(name, import.meta.url)
const temp = path.join(os.tmpdir(), 'doodle-derby-doodles')
fs.mkdirSync(temp, { recursive: true })

// Kinds by level (my own judgement). `=` gives the name in the dataset when players would say it differently.
const KINDS = {
  easy: 'sun, ice cream, star, tree, flower, house, apple, banana, fish, cat, snake, car, umbrella, snowman, cloud, moon, rainbow, pizza, donut, key, book, envelope, ladder, glasses=eyeglasses, hat, t-shirt, sock, candle, clock, carrot, mushroom, lollipop, cactus, light bulb, pencil, scissors, chair, cup, lightning, butterfly',
  medium: 'bird, dog, duck, pig, sheep, rabbit, snail, spider, crab, bee, owl, bus, truck, bicycle, airplane, train, boat=sailboat, turtle=sea turtle, crown, strawberry, pineapple, watermelon, grapes, hamburger, cake=birthday cake, castle, tent, hot air balloon, guitar, bed, whale, television, shoe, fork, snowflake',
  hard: 'shark, lion, horse, elephant, giraffe, octopus, camel, penguin, frog, kangaroo, hedgehog, pants, lighthouse, windmill, bridge, helicopter, submarine, tractor, skateboard, hammer, camera, toothbrush, flamingo, teapot, palm tree',
}
const kinds = Object.entries(KINDS).flatMap(([level, list]) =>
  list.split(', ').map((x) => {
    const [answer, source = answer] = x.split('=')
    return { answer, source, level }
  }),
)
const INK = '#263544'

async function rows(source) {
  const file = path.join(temp, source.replace(/ /g, '-') + '.ndjson')
  if (!fs.existsSync(file)) {
    const url = `https://storage.googleapis.com/quickdraw_dataset/full/simplified/${encodeURIComponent(source)}.ndjson`
    const res = await fetch(url, { headers: { Range: 'bytes=0-460799' } })
    if (!res.ok) throw Error(`${source}: ${res.status}`)
    fs.writeFileSync(file, await res.text())
  }
  return fs.readFileSync(file, 'utf8').split('\n').slice(0, -1).filter(Boolean).map((line) => JSON.parse(line)).filter((r) => r.recognized)
}

/** The same taste as the solo set in web/: big, not too simple, not a scribble. */
function score({ drawing }) {
  const xs = drawing.flatMap((s) => s[0]),
    ys = drawing.flatMap((s) => s[1]),
    width = Math.max(...xs) - Math.min(...xs),
    height = Math.max(...ys) - Math.min(...ys),
    side = Math.max(width, height)
  if (drawing.length > 16 || xs.length < 12 || xs.length > 220 || side < 65 || Math.min(width, height) < 8) return -Infinity
  return (Math.min(width, height) / side) * 12 + (side / 256) * 18 - Math.abs(xs.length + drawing.length * 8 - 112) - Math.max(0, drawing.length - 10) * 9
}

function simplify(points, tolerance) {
  if (points.length < 3) return points
  const [a, b] = [points[0], points.at(-1)],
    [dx, dy] = [b[0] - a[0], b[1] - a[1]],
    long = dx * dx + dy * dy
  let far = 0,
    at = 0
  points.forEach(([x, y], i) => {
    const t = long ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / long)) : 0
    const d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)
    if (d > far) [far, at] = [d, i]
  })
  return far <= tolerance ? [a, b] : [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)]
}

/** On a 512 board with a margin, few points. */
function convert({ drawing }) {
  const xs = drawing.flatMap((s) => s[0]),
    ys = drawing.flatMap((s) => s[1]),
    [x0, y0] = [Math.min(...xs), Math.min(...ys)],
    [w, h] = [Math.max(...xs) - x0, Math.max(...ys) - y0],
    scale = 448 / Math.max(w, h)
  return drawing.map(([px, py]) => simplify(px.map((x, i) => [Math.round((x - x0) * scale + (512 - w * scale) / 2), Math.round((py[i] - y0) * scale + (512 - h * scale) / 2)]), 2.4))
}

const length = (points) => points.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 8), 0)

/** Five steps with about the same ink. Cuts between strokes where it can, inside a long stroke where it must. */
function cut(drawing) {
  const total = drawing.reduce((sum, s) => sum + length(s), 0)
  const out = [],
    steps = []
  let left = drawing.map((s) => [...s]),
    ink = total
  for (let step = 0; step < 5; step++) {
    let want = ink / (5 - step),
      used = 0
    const goal = want
    while (left.length && step < 4) {
      const stroke = left[0],
        size = length(stroke)
      if (used + size <= goal * 1.35 && left.length > 0 && !(left.length === 1 && used === 0 && size > goal * 1.35)) {
        if (used && used + size > goal * 1.1) break
        out.push(left.shift())
        used += size
        continue
      }
      if (used > goal * 0.5) break
      // Cut inside this stroke.
      let gone = 8,
        i = 1
      const need = goal - used
      while (i < stroke.length - 1 && gone + Math.hypot(stroke[i][0] - stroke[i - 1][0], stroke[i][1] - stroke[i - 1][1]) < need) {
        gone += Math.hypot(stroke[i][0] - stroke[i - 1][0], stroke[i][1] - stroke[i - 1][1])
        i++
      }
      const [a, b] = [stroke[i - 1], stroke[i]],
        gap = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        u = Math.max(0.1, Math.min(0.9, (need - gone) / gap)),
        mid = [Math.round(a[0] + (b[0] - a[0]) * u), Math.round(a[1] + (b[1] - a[1]) * u)]
      out.push([...stroke.slice(0, i), mid])
      left[0] = [mid, ...stroke.slice(i)]
      used = goal
      break
    }
    if (step === 4) out.push(...left.splice(0))
    steps.push(out.length)
    ink = left.reduce((sum, s) => sum + length(s), 0)
  }
  return { strokes: out.map((s) => s.flat()), steps }
}

const svgPath = (points) => {
  let d = ''
  for (let i = 0; i < points.length; i += 2) d += `${i ? 'L' : 'M'}${points[i]} ${points[i + 1]}`
  return d
}
const picture = (strokes, x, y, size, fresh = Infinity) =>
  `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="-20 -20 552 552"><rect x="-16" y="-16" width="544" height="544" fill="#fff" stroke="#ccc" stroke-width="4"/>${strokes
    .map((s, i) => `<path d="${svgPath(s)}" fill="none" stroke="${i >= fresh ? '#d33' : INK}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`)
    .join('')}</svg>`
async function sheet(name, width, height, body) {
  const { default: sharp } = await import('sharp') // comes with wrangler
  const file = path.join(temp, name)
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#eee"/>${body}</svg>`)).png().toFile(file)
  console.log(file)
}
const label = (text, x, y) => `<text x="${x}" y="${y}" font-family="Arial" font-size="13" font-weight="bold">${text}</text>`

async function candidates({ source }) {
  return (await rows(source)).map((row) => ({ row, score: score(row) })).filter((x) => x.score > -Infinity).sort((a, b) => b.score - a.score || (a.row.key_id < b.row.key_id ? -1 : 1)).slice(0, 10).map((x) => x.row)
}

async function look() {
  const CELL = 78
  const list = []
  for (const kind of kinds) list.push({ ...kind, found: await candidates(kind) })
  fs.writeFileSync(path.join(temp, 'candidates.json'), JSON.stringify(list.map(({ answer, level, found }) => ({ answer, level, keys: found.map((r) => r.key_id) }))))
  for (let from = 0, n = 1; from < list.length; from += 24, n++) {
    const body = list.slice(from, from + 24).map((kind, i) => {
      const x = (i % 2) * (CELL * 10 + 12),
        y = (i >> 1) * (CELL + 16)
      return label(`${kind.answer} (0 to ${kind.found.length - 1})`, x + 4, y + 12) + kind.found.map((r, k) => picture(convert(r).map((s) => s.flat()), x + k * CELL, y + 15, CELL)).join('')
    })
    await sheet(`look-${n}.png`, CELL * 20 + 12, 12 * (CELL + 16), body.join(''))
  }
}

/** doodles.txt as [{ answer, level, source, key, thoughts }]. */
function chosen() {
  const list = []
  let kind, keys
  for (const line of fs.readFileSync(here('doodles.txt'), 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    if (line[0] === '#') {
      const [answer, level, all] = line.slice(1).split(',').map((x) => x.trim())
      kind = { answer, level, source: kinds.find((k) => k.answer === answer)?.source ?? answer }
      keys = all.split(' ')
      list.push(...keys.map((key) => ({ ...kind, key })))
    } else if (!keys?.length) throw Error(`thoughts without a drawing: ${line}`)
    else Object.assign(list[list.length - keys.length], { thoughts: line.split('|').map((x) => x.trim()) }), keys.shift()
  }
  return list
}
async function drawings() {
  const out = []
  for (const one of chosen()) {
    const row = (await rows(one.source)).find((r) => r.key_id === one.key)
    if (!row) throw Error(`${one.answer} ${one.key} not found`)
    out.push({ ...one, ...cut(convert(row)) })
  }
  return out
}

async function steps() {
  const CELL = 96
  const list = await drawings()
  for (let from = 0, n = 1; from < list.length; from += 30, n++) {
    const body = list.slice(from, from + 30).map((d, i) => {
      const x = (i % 3) * (CELL * 5 + 10),
        y = Math.floor(i / 3) * (CELL + 16)
      return label(`${d.answer} ${((from + i) % 6) + 1}`, x + 4, y + 12) + d.steps.map((end, k) => picture(d.strokes.slice(0, end), x + k * CELL, y + 15, CELL, k ? d.steps[k - 1] : 0)).join('')
    })
    await sheet(`steps-${String(n).padStart(2, '0')}.png`, 3 * (CELL * 5 + 10), 10 * (CELL + 16), body.join(''))
  }
}

const PLURAL = new Set(['glasses', 'grapes', 'scissors', 'pants'])
const say = (answer) => (PLURAL.has(answer) ? answer : `${/^[aeiou]/.test(answer) ? 'an' : 'a'} ${answer}`) + '!'

async function build() {
  const list = (await drawings()).map(({ answer, level, key, thoughts, strokes, steps }) => {
    const where = `${answer} ${key}`
    if (thoughts?.length !== 5 || thoughts.some((x) => !x || x.length > 40)) throw Error(`${where}: five short thoughts, please`)
    if (steps.length !== 5 || steps.some((n, i) => n <= (steps[i - 1] ?? 0))) throw Error(`${where}: an empty step`)
    const right = thoughts.indexOf('=')
    if (right >= 0 && thoughts.slice(right).some((x) => x !== '=')) throw Error(`${where}: it cannot forget the answer`)
    for (const x of thoughts) if (x !== '=' && (judge(x.replace(/[^\w -]/g, ''), answer) !== 'wrong' || new RegExp(`\\b${answer}`, 'i').test(x))) throw Error(`${where}: "${x}" gives it away`)
    return { key, answer, level, steps, right: right < 0 ? 5 : right, thoughts: thoughts.map((x) => (x === '=' ? say(answer) : x)), strokes }
  })
  if (new Set(list.map((d) => d.key)).size !== list.length) throw Error('a drawing twice')
  const text = `{"credit":"Quick, Draw! by Google, CC BY 4.0","doodles":[\n${list.map((d) => JSON.stringify(d)).join(',\n')}\n]}\n`
  fs.writeFileSync(here('../src/doodles.json'), text)
  const count = (of) => JSON.stringify(Object.fromEntries(Object.entries(Object.groupBy(list, of)).map(([k, v]) => [k, v.length])))
  console.log(`${list.length} drawings, ${new Set(list.map((d) => d.answer)).size} kinds, ${(text.length / 1024).toFixed(0)} KB`)
  console.log('levels', count((d) => d.level), 'robot right from step', count((d) => (d.right < 5 ? d.right + 1 : 'never')))
}

await { look, steps }[process.argv[2]]?.()
if (!process.argv[2]) await build()
