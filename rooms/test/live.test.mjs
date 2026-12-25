// Five robot players against the real Worker (wrangler dev), through the client the game uses (web/src/room.ts).
// Every message that reaches any robot is kept and scanned for answers. Times are short, so this takes about a minute.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { unstable_startWorker } from 'wrangler'
import { RoomClient, createRoom, encodePose, lookup } from '../../web/src/room.ts'

const ORIGIN = 'http://localhost:5173'
const PORT = 8799
const base = `http://127.0.0.1:${PORT}`
const TIMES = { riddle: 100, draw: 3000, grace: 500, redraw: 600, guess: 400, answer: 150, train: 6000, clay: 1000, countdown: 400, silence: 700, tail: 2500, race: 9000, fastest: 500, vote: 800, podium: 4000, away: 700, seat: 1500, empty: 1500, gone: 20000, warm: 700, early: 1000 }
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const ink = [{ color: '#263544', size: 9, points: Array.from({ length: 200 }, (_, i) => (i * 7) % 512) }]
const words = ['zebra', 'teapot', 'octopus', 'giraffe', 'tractor']

// Browsers send an Origin by themselves; Node has to be told. `address` keeps the per-address limits of tests apart.
let address = '10.0.0.1'
const realFetch = globalThis.fetch
globalThis.fetch = (url, options = {}) => realFetch(url, String(url).startsWith(base) ? { ...options, headers: { Origin: ORIGIN, 'CF-Connecting-IP': address, ...options.headers } } : options)
const RealSocket = globalThis.WebSocket
let wire // what each robot was sent, in order: { to, data }
class Socket extends RealSocket {
  constructor(url) {
    super(url, { headers: { Origin: ORIGIN, 'CF-Connecting-IP': address } })
    this.addEventListener('message', ({ data }) => wire?.push({ to: this, data }))
  }
}
globalThis.WebSocket = Socket

let worker, api
const warm = []
before(async () => {
  api = createServer((req, res) => {
    let body = ''
    req.on('data', (x) => (body += x))
    req.on('end', () => {
      warm.push({ url: req.url, key: req.headers['x-room-key'], ...JSON.parse(body) })
      res.end('{}')
    })
  })
  await new Promise((done) => api.listen(8798, '127.0.0.1', done))
  worker = await unstable_startWorker({
    config: new URL('../wrangler.jsonc', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'),
    bindings: {
      TIMES: { type: 'json', value: TIMES },
      API: { type: 'plain_text', value: 'http://127.0.0.1:8798' },
      ROOM_KEY: { type: 'plain_text', value: 'test-key' },
      ORIGINS: { type: 'plain_text', value: `${ORIGIN},https://derby-*.example.app` },
    },
    dev: { server: { hostname: '127.0.0.1', port: PORT }, inspector: false, persist: false, watch: false, logLevel: 'error' },
  })
  await worker.ready
})
const everybody = []
after(async () => {
  for (const r of everybody) r.stop()
  await worker?.dispose()
  api?.close()
})

async function until(check, what, ms = 15000) {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw Error('gave up waiting for: ' + what)
    await sleep(15)
  }
}

/** Plays like a phone does: draws, guesses, gets ready, races, votes. */
class Robot {
  constructor(client, i) {
    this.client = client
    this.i = i
    this.speed = 3 - i * 0.17
    this.done = new Set()
    this.asleep = false
    this.log = []
    this.timer = setInterval(() => this.step(), 40)
    client.on((m) => this.log.push(m))
  }
  get room() {
    return this.client.getSnapshot().room
  }
  get me() {
    return this.client.getSnapshot().you
  }
  once(key, act) {
    const id = `${this.room.round} ${key}`
    if (this.done.has(id)) return
    this.done.add(id)
    act()
  }
  step() {
    const { client, room, me } = this
    if (!room || this.asleep || client.getSnapshot().status !== 'open') return
    if (room.phase === 'draw') {
      this.once('stroke', () => client.send({ t: 'stroke' }))
      if (this.i !== this.slow || client.now() > room.phaseEndsAt - 1200)
        this.once('drawn', () => client.send({ t: 'drawn', creatureId: String(this.i + 1).repeat(32), answer: words[this.i], strokes: ink }))
    }
    if (room.phase === 'reveal') {
      this.once('ready', () => client.ready(true))
      const d = room.doodle
      if (d && !d.answer && d.artist !== me) {
        this.once('wrong ' + d.artist, () => client.send({ t: 'guess', text: 'a sausage' }))
        this.once('own ' + d.artist, () => client.send({ t: 'guess', text: words[this.i] })) // gives nothing away
        if ((this.i + d.index) % 2) this.once('right ' + d.artist, () => client.send({ t: 'guess', text: this.answers.get(d.artist) }))
      }
    }
    if (room.phase === 'race') {
      const time = client.raceTime()
      if (time < 0) return
      room.players.forEach((p, index) => {
        if (!client.drives(index)) {
          client.pose(index)
          return
        }
        const x = time * (p.bot ? 2 + index * 0.1 : p.id === me ? this.speed : 1.9)
        client.sendPose({ index, gear: 1, falls: this.i, stamina: 0.5, time, qpos: [x, 0, 1, 1, 0, 0, 0] })
        if (x > 9) this.once('finish ' + p.id, () => client.send({ t: 'finish', time, falls: this.i, ...(p.id === me ? {} : { player: p.id }) }))
      })
    }
    if (room.phase === 'podium') {
      const other = room.players.find((p) => !p.bot && p.id !== me)
      if (other) this.once('vote', () => client.send({ t: 'vote', player: other.id }))
      if (room.host === me && room.awards?.some((a) => a.kind === 'votes')) this.once('next', () => setTimeout(() => client.send({ t: 'next' }), 250))
    }
  }
  stop() {
    clearInterval(this.timer)
    this.client.leave()
  }
}

async function party(n) {
  const first = await createRoom('Robot 1', base)
  const clients = [first]
  await until(() => first.getSnapshot().status === 'open', 'the first to join')
  for (let i = 1; i < n; i++) {
    clients.push(new RoomClient(first.code, 'Robot ' + (i + 1), base))
    await until(() => clients[i].getSnapshot().status === 'open', 'joining')
  }
  const robots = clients.map((c, i) => new Robot(c, i))
  everybody.push(...robots)
  const answers = new Map(robots.map((r) => [r.me, words[r.i]]))
  for (const r of robots) r.answers = answers
  return { robots, answers, code: first.code }
}

const norm = (text) => text.toLowerCase().replace(/[^a-z]/g, '')

test('5 robots finish 3 rounds; one drops mid-race, is taken over and returns; all see one order; nothing leaks', async () => {
  wire = []
  const { robots, answers, code } = await party(5)
  const [host] = robots
  robots[4].slow = 4 // draws until almost the end, so the sculptor needs a second call
  assert.deepEqual(await lookup(code, base), { exists: true, space: 0 })
  await sleep(300)
  assert.equal(warm.length, 0, 'nothing wakes in the lobby')
  host.client.send({ t: 'start' })

  const orders = []
  for (let round = 1; round <= 3; round++) {
    await until(() => host.room.round === round && host.room.phase === 'race', `race ${round}`, 25000)
    if (round === 2) {
      const lost = robots[2],
        index = host.room.players.findIndex((p) => p.id === lost.me)
      await until(() => host.client.raceTime() > 0.6, 'the race to run')
      lost.client.tries = 1 // away for about a second, longer than the silence allowed here
      lost.client.ws.close() // the line drops
      lost.asleep = true
      const others = robots.filter((r) => r !== lost)
      await until(() => others.every((r) => r.client.getSnapshot().taken.includes(lost.me)), 'the takeover')
      await until(() => host.client.drives(index), 'the host to drive it')
      await until(() => lost.client.getSnapshot().status === 'open', 'the return')
      await until(() => lost.client.getSnapshot().taken.includes(lost.me), 'the news that somebody else is driving')
      await until(() => lost.client.latest(index), 'a pose to carry on from')
      assert.ok(robots[1].client.pose(index), 'the others still see it move')
      lost.asleep = false
      lost.client.sendPose({ index, gear: 1, falls: 0, stamina: 1, time: lost.client.raceTime(), qpos: [...lost.client.latest(index).qpos] })
      await until(() => robots.every((r) => !r.client.getSnapshot().taken.length), 'the animal back')
      assert.ok(lost.client.drives(index) && !host.client.drives(index))
      assert.ok(robots[1].log.filter((m) => m.t === 'takeover').map((m) => m.on).join() === 'true,false')
    }
    await until(() => robots.every((r) => r.room.phase === 'podium' && r.room.round === round), `podium ${round}`, 15000)
    const seen = robots.map((r) => JSON.stringify(r.room.results.map((x) => [x.player, x.place, x.time])))
    assert.equal(new Set(seen).size, 1, 'one order for everybody')
    orders.push(seen[0])
    const { results } = host.room
    assert.deepEqual(results.map((r) => r.place), [1, 2, 3, 4, 5])
    assert.ok(results.every((r) => r.time > 0), 'everybody finished, the dropped one too')
    assert.deepEqual(results.map((r) => r.time), results.map((r) => r.time).toSorted((a, b) => a - b))
  }
  await until(() => robots.every((r) => r.room.phase === 'champion'), 'the champion')
  const points = robots.map((r) => JSON.stringify(r.room.players.map((p) => [p.id, p.points])))
  assert.equal(new Set(points).size, 1)
  assert.ok(host.room.players.every((p) => p.points >= 3 * 70))

  // Machines: the sculptor first, again while somebody still draws, then the trainers once a round.
  assert.ok(warm.every((x) => x.url === '/warm' && x.key === 'test-key'))
  assert.equal(warm[0].kind, 'clay')
  assert.ok(warm.filter((x) => x.kind === 'clay').length > 3)
  assert.deepEqual(warm.filter((x) => x.kind === 'training').map((x) => x.count), [5, 5, 5])

  // Scan everything every robot was sent. An answer may only show up once `doodle.answer` was published in that round.
  const open = new Map()
  const owner = new Map() // line -> player
  let checked = 0
  for (const { to, data } of wire) {
    if (typeof data !== 'string') continue
    const m = JSON.parse(data)
    if (m.t === 'welcome') owner.set(to, m.you)
    if (m.room?.round) {
      const seen = open.get(to) ?? { round: 0 }
      if (seen.round !== m.room.round) open.set(to, { round: m.room.round, over: new Set() })
      if (m.room.doodle?.answer) open.get(to).over.add(m.room.doodle.artist)
      if (['race', 'podium', 'champion'].includes(m.room.phase)) for (const id of answers.keys()) open.get(to).over.add(id)
    }
    delete m.room?.riddle
    const text = norm(JSON.stringify(m))
    for (const [artist, answer] of answers) {
      if (open.get(to)?.over.has(artist)) continue
      assert.ok(!text.includes(answer), `${answer} leaked: ${data.slice(0, 300)}`)
      // Not even the id: anybody can look a creature's name up with it. Its own artist may have it.
      const id = m.room?.players.find((p) => p.id === artist)?.creatureId
      assert.ok(!id || owner.get(to) === artist, 'a creature id came early')
      checked++
    }
  }
  assert.ok(checked > 500, `scanned ${checked}`)
  assert.ok(!wire.some(({ data }) => typeof data === 'string' && JSON.parse(data).t !== 'welcome' && data.includes(robots[0].client.token)), 'tokens stay private')
  wire = undefined
  robots.forEach((r) => r.stop())
})

test('one player and four bots: a whole round alone', async () => {
  address = '10.0.0.2'
  const { robots } = await party(1)
  const [solo] = robots
  solo.answers = new Map() // guesses wrong all the time
  solo.client.send({ t: 'start' })
  await until(() => solo.room.phase === 'reveal', 'the doodles')
  const artists = new Set()
  while (solo.room.phase === 'reveal') {
    if (solo.room.doodle) artists.add(solo.room.doodle.artist)
    await sleep(15)
  }
  assert.equal(artists.size, 4)
  assert.ok(!artists.has(solo.me))
  await until(() => solo.room.phase === 'podium', 'the podium')
  assert.equal(solo.room.results.length, 5)
  assert.ok(solo.room.results.every((r) => r.time > 0), 'this phone reported the bots as well')
  solo.stop()
})

test('the host leaves mid-race and the race still ends for everybody', async () => {
  address = '10.0.0.3'
  const { robots } = await party(3)
  const [host, a, b] = robots
  host.client.send({ t: 'start' })
  await until(() => a.room.phase === 'race' && a.client.raceTime() > 0.5, 'the race')
  host.stop()
  await until(() => a.room.host === a.me && b.room.host === a.me, 'the longest-connected as host')
  await until(() => a.room.phase === 'podium' && b.room.phase === 'podium', 'the podium')
  assert.deepEqual(a.room.results, b.room.results)
  assert.ok(a.room.results.every((r) => r.time > 0), 'bots and the old host were driven home')
  a.stop()
  b.stop()
})

/** A bare line, for things the real client never does. */
async function line(code, join = { t: 'join', name: 'Bare' }) {
  const ws = new Socket(`${base.replace('http', 'ws')}/rooms/${code}/ws`)
  ws.binaryType = 'arraybuffer'
  const got = []
  let closed
  ws.addEventListener('message', ({ data }) => got.push(typeof data === 'string' ? JSON.parse(data) : data))
  ws.addEventListener('close', (e) => (closed = e.code))
  await until(() => ws.readyState !== 0, 'the line')
  if (join && ws.readyState === 1) ws.send(JSON.stringify(join))
  return { ws, got, closed: () => closed, first: async (t) => (await until(() => got.some((m) => m.t === t), t), got.find((m) => m.t === t)) }
}

test('wrong codes, full rooms, empty names, strange origins', async () => {
  address = '10.0.0.4'
  assert.deepEqual(await lookup('ZZZZ', base), { exists: false, space: 0 })
  assert.deepEqual(await (await fetch(`${base}/rooms/abcd`)).json(), { exists: false, space: 0 })
  for (const code of ['ZZZZ', 'nope', 'AAAAA']) {
    const wrong = await line(code)
    assert.equal((await wrong.first('error')).code, 'no-room')
    await until(() => wrong.closed(), 'the close')
  }
  const missing = new RoomClient('ZZZY', 'Lost', base)
  await until(() => missing.getSnapshot().status === 'over', 'an end, not endless tries')
  assert.equal(missing.getSnapshot().error, 'no-room')

  const { code } = await (await fetch(`${base}/rooms`, { method: 'POST' })).json()
  assert.match(code, /^[A-HJ-NP-Z]{4}$/)
  assert.deepEqual(await lookup(code, base), { exists: true, space: 5 })
  const nameless = await line(code, { t: 'join', name: '  ' })
  assert.equal((await nameless.first('error')).code, 'name')
  nameless.ws.send(JSON.stringify({ t: 'join', name: 'Now with a name' })) // the same line may try again
  assert.equal((await nameless.first('welcome')).room.players[0].name, 'Now with a n'.trim())
  const lines = [nameless]
  for (let i = 0; i < 4; i++) lines.push(await line(code)), await lines.at(-1).first('welcome')
  assert.equal((await (await line(code)).first('error')).code, 'full')

  for (const Origin of ['https://evil.example', 'https://derby-a.evil.app', 'https://derby-.example.app'])
    assert.equal((await fetch(`${base}/rooms`, { method: 'POST', headers: { Origin } })).status, 403)
  assert.equal((await fetch(`${base}/rooms`, { method: 'OPTIONS', headers: { Origin: 'https://derby-x1.example.app' } })).status, 204)
  assert.equal((await realFetch(`${base}/rooms/${code}`)).status, 403)

  // The room goes when everybody has gone.
  for (const l of lines) l.ws.close()
  await sleep(TIMES.empty + 700)
  assert.deepEqual(await lookup(code, base), { exists: false, space: 0 })
})

test('oversized and endless messages end the line, not the room', async () => {
  address = '10.0.0.5'
  const { code } = await (await fetch(`${base}/rooms`, { method: 'POST' })).json()
  const calm = await line(code)
  const { you } = await calm.first('welcome')
  const big = await line(code)
  big.ws.send(JSON.stringify({ t: 'guess', text: 'x'.repeat(60000) }))
  await until(() => big.closed() === 1009, 'too big, text')
  const wide = await line(code)
  await wide.first('welcome')
  wide.ws.send(new ArrayBuffer(5000))
  await until(() => wide.closed() === 1009, 'too big, pose')
  const loud = await line(code)
  await loud.first('welcome')
  const before = calm.got.length
  for (let i = 0; i < 300; i++) loud.ws.send(JSON.stringify({ t: 'react', emoji: '😂' }))
  await until(() => loud.closed() === 1008, 'too fast')
  assert.ok(calm.got.slice(before).filter((m) => m.t === 'react').length <= 40)
  calm.ws.send('not json')
  calm.ws.send('null')
  calm.ws.send(encodePose({ index: 200, gear: 0, falls: 0, stamina: 0, time: 0, qpos: [] }))
  calm.ws.send(JSON.stringify({ t: 'ping', at: 5 }))
  assert.equal((await calm.first('pong')).at, 5)
  await until(() => calm.got.findLast((m) => m.t === 'state').room.players.length === 1, 'the others gone from the lobby')
  assert.equal(calm.got.findLast((m) => m.t === 'state').room.host, you)
  calm.ws.close()
})

test('too many rooms from one address are refused', async () => {
  address = '10.0.0.6'
  const statuses = []
  for (let i = 0; i < 14; i++) statuses.push((await fetch(`${base}/rooms`, { method: 'POST' })).status)
  assert.equal(statuses[0], 200)
  assert.equal(statuses.at(-1), 429)
  address = '10.0.0.7'
  assert.equal((await fetch(`${base}/rooms`, { method: 'POST' })).status, 200)
})
