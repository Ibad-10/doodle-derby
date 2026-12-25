// Guess the Doodle with robot players against the real Worker (wrangler dev), through the client the game uses.
// It has its own Worker, port and clock. Not next to live.test.mjs: two Workers at once starve a small laptop.
import { pace } from '../src/guess.ts'
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { unstable_startWorker } from 'wrangler'
import { RoomClient, createRoom, doodleStep, funniest } from '../../web/src/room.ts'
import { NEAR, closeness } from '../../shared/near.ts'
import library from '../src/doodles.json' with { type: 'json' }

const ORIGIN = 'http://localhost:5173'
const PORT = 8797
const base = `http://127.0.0.1:${PORT}`
const TIMES = { step: 220, reveal: 120, podium: 20000, away: 700, seat: 1500, empty: 1500, gone: 20000 }
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

const realFetch = globalThis.fetch
globalThis.fetch = (url, options = {}) => realFetch(url, { ...options, headers: { Origin: ORIGIN, ...options.headers } })
const RealSocket = globalThis.WebSocket
const wire = [] // everything any robot was sent
globalThis.WebSocket = class extends RealSocket {
  constructor(url) {
    super(url, { headers: { Origin: ORIGIN } })
    this.addEventListener('message', ({ data }) => wire.push(JSON.parse(data)))
  }
}

let worker
const robots = []
before(async () => {
  worker = await unstable_startWorker({
    config: new URL('../wrangler.jsonc', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'),
    bindings: { TIMES: { type: 'json', value: TIMES }, ORIGINS: { type: 'plain_text', value: ORIGIN } },
    dev: { server: { hostname: '127.0.0.1', port: PORT }, inspector: false, persist: false, watch: false, logLevel: 'error' },
  })
  await worker.ready
})
after(async () => {
  for (const r of robots) r.stop()
  await worker?.dispose()
})

async function until(check, what, ms = 10000) {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw Error('gave up waiting for: ' + what)
    await sleep(15)
  }
}

/** The drawing a robot is looking at: a person would know it by sight, a robot by its first strokes. */
const know = (d) => library.doodles.find((x) => d.strokes.every((s, i) => String(s.points) === String(x.strokes[i])))

class Robot {
  constructor(client, i) {
    this.client = client
    this.i = i
    this.said = new Set()
    this.timer = setInterval(() => this.step(), 30)
    robots.push(this)
  }
  get room() {
    return this.client.getSnapshot().room
  }
  get me() {
    return this.client.getSnapshot().you
  }
  once(key, text) {
    if (this.said.has(key)) return
    this.said.add(key)
    this.client.send({ t: 'guess', text })
  }
  /** Robot 1 sees it in the first step, robot 2 in the second and so on. One of them misses each doodle. */
  step() {
    const d = this.room?.doodle
    if (!d || d.answer || this.client.getSnapshot().status !== 'open') return
    const at = d.startsAt
    // First a wild guess, a near one or nonsense.
    const near = () => Object.entries(NEAR[know(d).answer]).filter(([, score]) => score < 90)[this.i][0]
    this.once('wrong ' + at, this.i === 0 ? 'sausage' : this.i === 4 ? 'qwxzvk' : near())
    if ((this.i + d.index) % 5 && doodleStep(d, this.client.now()).step >= this.i) this.once('right ' + at, know(d).answer)
  }
  stop() {
    clearInterval(this.timer)
    this.client.leave()
  }
}
async function join(code, i) {
  const client = code ? new RoomClient(code, 'Robot ' + (i + 1), base) : await createRoom('Robot 1', base)
  await until(() => client.getSnapshot().status === 'open', 'joining')
  return new Robot(client, i)
}

test('5 robots play a whole match; one leaves, one comes in halfway; all see the same end and nothing leaks', async () => {
  const host = await join(undefined, 0)
  const { code } = host.client
  for (let i = 1; i < 4; i++) await join(code, i)
  assert.equal(host.room.mode, 'derby')
  host.client.start('guess')
  await until(() => host.room.doodle?.index === 1, 'the second doodle')
  const late = await join(code, 4) // the fifth, halfway
  assert.equal(late.room.mode, 'guess')
  assert.equal(late.room.players.length, 5)
  assert.equal(late.room.players.find((p) => p.id === late.me).ready, false)
  await until(() => host.room.doodle?.index === 5, 'the sixth doodle', 20000)
  robots[3].stop()
  await until(() => host.room.phase === 'podium', 'the end', 30000)

  const here = robots.filter((r) => r !== robots[3])
  await until(() => here.every((r) => r.room.phase === 'podium'), 'the end for all')
  assert.equal(new Set(here.map((r) => JSON.stringify([r.room.results, r.room.awards, r.room.players]))).size, 1)
  const { results, awards, players } = host.room
  assert.ok(players.every((p) => !p.bot))
  assert.deepEqual(results.map((r) => r.points), results.map((r) => r.points).toSorted((a, b) => b - a))
  assert.ok(results.find((r) => r.player === late.me).points > 0, 'the late one played')
  assert.ok(results.find((r) => r.player === host.me).points > 1000)
  assert.deepEqual(awards.map((a) => a.kind).sort(), ['eye', 'wildest'])
  assert.equal(awards.find((a) => a.kind === 'eye').player, host.me)

  // Every message to every robot, in order.
  let checked = 0,
    ends = 0,
    near = 0
  for (const m of wire) {
    if (m.t === 'guess' && m.right) assert.equal(m.text, '')
    const d = m.room?.doodle
    if (!d) continue
    const real = know(d)
    assert.equal(d.artist, '')
    if (d.answer) {
      ends++
      near += d.closest.length
      assert.equal(d.strokes.length, real.strokes.length)
      assert.ok(d.closest.every((x) => x.points > 0 && x.points <= 80 && !d.solved.includes(x.player)))
      if (funniest(d)) assert.ok(funniest(d).text)
      continue
    }
    checked++
    const step = real.steps.indexOf(d.strokes.length) // only whole steps are ever sent
    const now = m.now ?? d.startsAt
    assert.ok(step >= 0 && step <= Math.floor((now - d.startsAt) / Math.round(TIMES.step * pace(d.index))), `strokes came early: step ${step}, ${now - d.startsAt} ms in, ${m.t}, doodle ${d.index}`)
    assert.equal(d.closest ?? funniest(d), undefined)
    JSON.stringify(m, (k, v) => {
      if (typeof v === 'string') assert.ok(!new RegExp(`\\b${real.answer}\\b`, 'i').test(v) && closeness(v, real.answer) < 100, `${real.answer} leaked: ${v}`)
      return v
    })
  }
  assert.ok(checked > 200 && ends >= 40 && near > 0, `scanned ${checked}, ${ends} ends, ${near} near misses`)

  // Play again keeps the room.
  host.client.start('guess')
  await until(() => here.every((r) => r.room.phase === 'reveal'), 'the next match')
  assert.ok(host.room.players.every((p) => p.points < 1000))
  for (const r of here) r.stop()
})

test('one player: starts at once, no bots, ten doodles', async () => {
  const solo = await join(undefined, 0)
  solo.client.start('guess')
  await until(() => solo.room.phase === 'reveal', 'the first doodle', 1000)
  assert.equal(solo.room.players.length, 1)
  const seen = new Set()
  await until(() => (solo.room.doodle && seen.add(solo.room.doodle.startsAt), solo.room.phase === 'podium'), 'the end', 25000)
  assert.equal(seen.size, 10)
  assert.equal(solo.room.results.length, 1)
  assert.equal(solo.room.results[0].player, solo.me)
  assert.ok(solo.room.results[0].points > 2000)
  solo.stop()
})

test('the leaderboard keeps the best game of each player, hides the ids and turns down nonsense', async () => {
  const id = (n) => String(n).repeat(32), at = base + '/rooms/board'
  const send = (body) => fetch(at, { method: 'POST', body: JSON.stringify(body) })
  const add = async (n, name, points) => { const r = await send({ id: id(n), name, points }); assert.equal(r.status, 200); return r.json() }
  await add(1, 'Ann', 1200)
  assert.deepEqual((await add(2, 'Bo', 1500)).you, { rank: 1, points: 1500 })
  const again = await add(1, 'Annie', 900) // a worse game does not count, a new name does
  assert.deepEqual(again.today, [{ rank: 1, name: 'Bo', points: 1500 }, { rank: 2, name: 'Annie', points: 1200, you: true }])
  assert.deepEqual(again.week, again.today)
  assert.equal(again.players, 2)
  const ask = async (n, points) => (await (await fetch(`${at}?id=${id(n)}&points=${points}`)).json()).would
  assert.deepEqual(await ask(3, 1300), { rank: 2, next: { rank: 1, name: 'Bo', points: 1500 } }) // looking puts nothing on the board
  assert.deepEqual(await ask(3, 1600), { rank: 1 })
  assert.equal(await ask(3, 9999), undefined)
  assert.equal((await send({ id: id(3), name: 'f u c k', points: 100 })).status, 422)
  for (const bad of [{ id: id(3), name: 'Cy', points: 5001 }, { id: id(3), name: 'Cy', points: 1.5 }, { id: 'x', name: 'Cy', points: 5 }, null]) assert.equal((await send(bad)).status, 400)
  const seen = await (await fetch(at)).text()
  assert.ok(!seen.includes(id(1)) && !seen.includes('you') && seen.includes('Annie'))
})
