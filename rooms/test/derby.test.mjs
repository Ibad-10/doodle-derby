// Whole races on three phones at once: the real rules (game.ts), the real client (web/src/room.ts), the real physics and driver changes
// (web/src/course), and a line with late and uneven messages. All on a pretend clock, so nothing depends on this machine.
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import loadMujoco from '../../web/node_modules/@mujoco/mujoco/mujoco.js'
import { bots } from '../../tests/bots.mjs'
import { STARTS, road } from '../../web/src/course/course.js'
import { makeHeat } from '../../web/src/course/heat.ts'
import { mix } from '../../web/src/course/mix.js'
import { makeLink } from '../../web/src/party/link.ts'
import { DID, RoomClient, decodePose, encodePose, quit } from '../../web/src/room.ts'
import { Racer } from '../../web/src/sim.js'
import { Game, TIMES, fresh } from '../src/game.ts'

const mujoco = await loadMujoco()
const ink = [{ color: '#263544', size: 9, points: [10, 10, 200, 200] }]

test('what befell an animal travels with its pose, and old readers of the bytes still see the falls and the time', () => {
  const sent = { index: 4, gear: 5, falls: 2, stamina: 1, time: 3, qpos: [1, 2, 3, 1, 0, 0, 0], did: DID.indexOf('paint'), colour: 3 }
  const got = decodePose(encodePose(sent))
  assert.deepEqual([got.index, got.gear, got.falls, got.did, got.colour], [4, 5, 2, 3, 3])
  assert.equal(decodePose(encodePose({ ...sent, did: undefined, colour: undefined })).gear, 5)
})

/** A room, its clock and its lines. Every phone has its own line with its own lateness. */
function world({ late = 60, uneven = 50, seed = 5 } = {}) {
  let dice = seed
  const random = () => ((dice = (dice * 16807) % 2147483647), dice / 2147483647)
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 })
  const clock = performance.now
  performance.now = () => Date.now() - 900_000
  const lines = new Map()
  const deliver = (id, data) => lines.get(id)?.arrive(data)
  const game = new Game(fresh('ABCD', Date.now()), {}, {
    now: () => Date.now(), random, warm() {}, drop() {},
    send: (id, msg) => deliver(id, JSON.stringify(msg)),
    pose: (data, from) => { for (const id of lines.keys()) if (id !== from) deliver(id, data) },
  })
  function settle() {
    game.tick()
    if (!game.dirty) return
    game.dirty = false
    for (const p of game.s.people) if (p.connected) deliver(p.id, JSON.stringify({ t: 'state', room: game.view(p.id), now: Date.now() }))
  }
  class Line {
    readyState = 0
    bufferedAmount = 0
    up = 0
    down = 0
    constructor() { setTimeout(() => { this.readyState = 1; this.onopen() }, late) }
    /** In order, but never evenly. */
    later(way, run) { this[way] = Math.max(this[way], Date.now() + late / 2 + random() * uneven); setTimeout(run, this[way] - Date.now()) }
    arrive(data) { this.later('down', () => { if (this.held) this.held.push(data); else if (this.readyState === 1) this.onmessage({ data }) }) }
    /** A page that hangs reads nothing either. Afterwards the letters wait until its first picture is done. */
    hang() { this.held = [] }
    wake() { const all = this.held; this.held = undefined; for (const data of all) this.onmessage({ data }) }
    send(data) {
      this.later('up', () => {
        if (this.gone) return
        if (typeof data !== 'string') return void game.pose(this.id, data)
        const m = JSON.parse(data)
        if (m.t !== 'join') { game.message(this.id, m); return settle() }
        const { person } = game.join(m.name, m.token)
        this.id = person.id
        lines.set(person.id, this)
        this.arrive(JSON.stringify({ t: 'welcome', you: person.id, token: person.token, now: Date.now(), room: game.view(person.id) }))
        game.catchUp(person.id, (pose) => this.arrive(pose))
        settle()
      })
    }
    close(code) { this.cut(code === 4005) }
    /** The room hears of it at once; this phone too, unless it was the phone that went away. */
    cut(quits = false) {
      if (this.gone) return
      this.gone = true
      this.readyState = 3
      if (lines.get(this.id) === this) { lines.delete(this.id); game.left(this.id, quits); settle() }
      this.onclose?.({ code: 1006 })
    }
  }
  const socket = globalThis.WebSocket
  globalThis.WebSocket = Line
  return { game, settle, end() { globalThis.WebSocket = socket; performance.now = clock; mock.timers.reset() } }
}

/** One phone: its race, and a note of every racer's place in every picture. */
class Phone {
  constructor(name) {
    this.name = name
    this.client = new RoomClient('ABCD', name, 'http://room.test')
    this.every = 16
    this.jump = { most: 0 }
    this.events = []
  }
  get room() { return this.client.getSnapshot().room }
  get me() { return this.client.getSnapshot().you }
  index(id = this.me) { return this.room.players.findIndex((p) => p.id === id) }
  open() {
    const course = road(mix('desert', this.room.courseSeed))
    this.link = makeLink(this.client)
    this.racers = this.room.players.map((_, i) => new Racer(mujoco, { ...bots[i % bots.length], race: { ...bots[i % bots.length].race, road: course, side: STARTS[i] } }))
    this.heat = makeHeat(this.racers, course, { seed: this.room.courseSeed, me: this.link.focus, bots: this.link.skills, net: this.link.net, start: this.link.time() })
    this.stop = this.link.listen(this.heat)
    this.was = undefined
  }
  picture() {
    if (!this.heat || this.asleep) return
    const { heat, link, racers } = this, before = heat.clock
    const events = heat.step(Math.max(0, link.time() - heat.clock), {})
    link.tell(heat, events)
    for (const e of events) this.events.push({ ...e, at: heat.clock, remote: racers[e.i].remote })
    const now = racers.map((r) => Array.from(r.data.qpos.slice(0, 3)))
    if (this.was && before > 0) now.forEach((p, i) => {
      const far = Math.hypot(...p.map((x, k) => x - this.was[i][k]))
      if (racers[i].remote && far > this.jump.most) this.jump = { most: far, i, at: heat.clock }
      // In a long picture an animal may cover what a fast runner does in that time.
      const extra = far / Math.max(1, 4.2 * (heat.clock - before))
      if (racers[i].remote && extra > (this.worst?.extra ?? 0)) this.worst = { extra, far, picture: heat.clock - before, i, at: heat.clock }
    })
    this.was = now
  }
  close() {
    this.stop?.()
    this.racers?.forEach((r) => r.dispose())
    this.heat = this.racers = undefined
  }
}

/** Runs the world for some seconds, a picture on each phone every so often. */
function run(w, phones, seconds, until = () => false) {
  for (let ms = 0; ms < seconds * 1000; ms += 4) {
    if (until()) return true
    mock.timers.tick(4)
    if (ms % 40 === 0) w.settle()
    for (const p of phones) if (Date.now() % p.every < 4) p.picture()
  }
  return until()
}
function gather(w, names) {
  const phones = names.map((name) => { const p = new Phone(name); run(w, [], 0.5); return p })
  phones[0].client.start('derby')
  run(w, [], TIMES.riddle / 1000 + 1)
  for (const p of phones) p.client.send({ t: 'drawn', creatureId: p.name.toLowerCase().repeat(8), answer: 'cat', strokes: ink })
  run(w, [], 1)
  for (const p of phones) p.client.ready(true)
  assert.ok(run(w, [], 120, () => phones.every((p) => p.room.phase === 'race')), 'the race begins')
  for (const p of phones) p.open()
  return phones
}
const finished = (w) => () => w.game.s.phase === 'podium'
const order = (p) => p.room.results.map((r) => r.player)

test('three phones, one race: same order for all, nobody jumps, throws and knocks are seen everywhere', () => {
  const w = world()
  try {
    const phones = gather(w, ['Ann', 'Bo', 'Cy'])
    phones[2].every = 48 // a slow phone
    assert.equal(new Set(phones.map((p) => p.room.courseSeed)).size, 1)
    assert.ok(run(w, phones, 140, finished(w)), 'everybody arrives')
    run(w, phones, 0.5)
    assert.equal(new Set(phones.map((p) => JSON.stringify(p.room.results))).size, 1)
    assert.ok(phones[0].room.results.every((r) => r.time > 20), 'nobody was left on the road')
    for (const p of phones) {
      assert.ok(p.jump.most < (p.every > 16 ? 0.8 : 0.4), `${p.name}: racer ${p.jump.i} moved ${p.jump.most.toFixed(2)} m in one picture at ${p.jump.at?.toFixed(1)} s`)
      assert.equal(p.racers.filter((r) => !r.remote).length, p === phones[0] ? 3 : 1, 'the host drives the two bots too')
      // The order on each screen while racing is the order the room made of it. Two in the same tenth may differ.
      const own = p.heat.order.map((i) => p.room.players[i].id), times = new Map(p.room.results.map((r) => [r.player, r.time]))
      own.forEach((id, k) => { if (k) assert.ok(times.get(id) > times.get(own[k - 1]) - 0.2, `${p.name} saw another order`) })
    }
    // What befalls an animal on the phone that drives it is shown on the others, once.
    for (const type of ['hit', 'launch', 'paint', 'snow', 'fall', 'finish']) {
      const real = phones.flatMap((p) => p.events.filter((e) => e.type === type && !e.remote && !e.again))
      for (const p of phones) {
        const shown = p.events.filter((e) => e.type === type && e.remote), due = real.filter((e) => !p.events.includes(e))
        const missed = due.filter((e) => !shown.some((x) => x.i === e.i && Math.abs(x.at - e.at) < 1))
        assert.ok(missed.length <= Math.ceil(due.length * 0.15), `${p.name} missed ${missed.length} of ${due.length} ${type}`)
        assert.ok(shown.length <= due.length * 1.2 + 1, `${p.name} saw ${shown.length} ${type} instead of ${due.length}`)
      }
    }
    phones.forEach((p) => p.close())
  } finally { w.end() }
})

test('phones that stutter: up to half a second between pictures, and nobody moves further than a fast runner could', () => {
  const w = world({ late: 90, uneven: 220, seed: 3 })
  try {
    const phones = gather(w, ['Ann', 'Bo', 'Cy'])
    let dice = 9
    const random = () => ((dice = (dice * 16807) % 2147483647), dice / 2147483647)
    for (const p of phones) p.due = 0
    const until = finished(w)
    for (let ms = 0; ms < 60000 && !until(); ms += 4) {
      mock.timers.tick(4)
      if (ms % 40 === 0) w.settle()
      for (const p of phones) if (ms >= p.due) {
        const long = random() < 0.12 ? 200 + 350 * random() : 16
        p.picture()
        // While a page works on a long picture it reads no messages either.
        p.due = ms + long
        if (long > 100) { p.client.ws.hang(); setTimeout(() => { p.picture(); p.client.ws.wake() }, long - 2) }
      }
    }
    for (const p of phones) assert.ok(p.worst.extra < 1, `${p.name}: ${JSON.stringify(p.worst)}`)
    phones.forEach((p) => p.close())
  } finally { w.end() }
})

test('a phone with two pictures a second keeps up with the race', () => {
  const w = world({ seed: 61 })
  try {
    const phones = gather(w, ['Ann', 'Bo']), [ann, bo] = phones
    bo.every = 480
    run(w, phones, TIMES.countdown / 1000)
    let most = 0
    for (let i = 0; i < 40 && w.game.s.phase === 'race'; i++) {
      run(w, phones, 0.5)
      ann.racers.forEach((r, k) => { if (!r.remote && r.finishedAt === null) most = Math.max(most, r.s - bo.racers[k].s) })
    }
    assert.ok(most < 4, `an animal was ${most.toFixed(1)} m behind on the slow phone`)
    assert.ok(bo.worst.extra < 1, JSON.stringify(bo.worst))
    phones.forEach((p) => p.close())
  } finally { w.end() }
})

test('a phone that sleeps gets its animal back where it is by then, and nobody sees a jump', () => {
  const w = world({ seed: 11 })
  try {
    const phones = gather(w, ['Ann', 'Bo', 'Cy']), [ann, bo, cy] = phones
    run(w, phones, 12 + TIMES.countdown / 1000)
    const i = bo.index(), slept = ann.racers[i].s
    bo.asleep = true
    run(w, phones, 7)
    assert.ok(ann.client.getSnapshot().taken.includes(bo.me))
    assert.equal(ann.racers[i].remote, false)
    assert.ok(ann.racers[i].s > slept + 6, `it ran on, from ${slept.toFixed(1)} to ${ann.racers[i].s.toFixed(1)} m`)
    bo.asleep = false
    run(w, phones, 1.5)
    assert.equal(bo.racers[i].remote, false)
    assert.ok(!cy.client.getSnapshot().taken.length)
    assert.equal(ann.racers[i].remote, true)
    for (const p of phones) assert.ok(Math.abs(p.racers[i].s - bo.racers[i].s) < 1.2, `${p.name} has it ${p.racers[i].s.toFixed(1)}, Bo ${bo.racers[i].s.toFixed(1)} m`)
    assert.ok(run(w, phones, 140, finished(w)))
    for (const p of [ann, cy]) assert.ok(p.jump.most < 0.5, `${p.name}: ${JSON.stringify(p.jump)}`)
    phones.forEach((p) => p.close())
  } finally { w.end() }
})

for (const [when, wait, hang] of [['at GO', 0, 5], ['later', 9, 4]])
  test(`a phone that hangs ${when} does not pull its animal back to where it thinks it is`, () => {
    const w = world({ seed: 17 })
    try {
      const phones = gather(w, ['Ann', 'Bo', 'Cy']), [ann, bo, cy] = phones, i = bo.index()
      run(w, phones, TIMES.countdown / 1000 - 0.2 + wait)
      bo.asleep = true
      bo.client.ws.hang()
      run(w, phones, hang)
      assert.equal(ann.racers[i].remote, false)
      bo.asleep = false
      bo.picture()
      bo.client.ws.wake()
      run(w, phones, 3)
      assert.equal(bo.racers[i].remote, false)
      assert.equal(ann.racers[i].remote, true)
      for (const p of [ann, cy]) assert.ok(p.jump.most < 0.5, `${p.name}: ${JSON.stringify(p.jump)}`)
      assert.ok(Math.abs(ann.racers[i].s - bo.racers[i].s) < 1.2, `${ann.racers[i].s} and ${bo.racers[i].s}`)
      phones.forEach((p) => p.close())
    } finally { w.end() }
  })

test('a reload in the middle of the race: the same animal, from where it is', () => {
  const w = world({ seed: 23 })
  try {
    const phones = gather(w, ['Ann', 'Bo']), [ann, bo] = phones, { me } = bo
    run(w, phones, 10 + TIMES.countdown / 1000)
    const kept = JSON.stringify({ code: 'ABCD', token: w.game.s.people.find((p) => p.id === me).token })
    globalThis.localStorage = { getItem: () => kept, setItem() {}, removeItem() {} }
    bo.client.ws.onclose = undefined
    bo.client.ws.cut()
    bo.close()
    run(w, [ann], 4) // the page loads
    const again = new Phone('Bo'), now = [ann, again]
    run(w, now, 0.5)
    assert.equal(again.me, me)
    again.open()
    run(w, now, 1.5)
    const i = ann.index(me)
    assert.ok(ann.racers[i].remote && !again.racers[i].remote)
    assert.ok(again.racers[i].s > 12 && Math.abs(ann.racers[i].s - again.racers[i].s) < 1.2, `${ann.racers[i].s} and ${again.racers[i].s}`)
    assert.ok(run(w, now, 140, finished(w)))
    run(w, now, 0.5)
    assert.deepEqual(order(ann), order(again))
    assert.ok(ann.jump.most < 0.5, JSON.stringify(ann.jump))
    now.forEach((p) => p.close())
  } finally { delete globalThis.localStorage; w.end() }
})

test('a reload on a phone that hangs while it builds the track: its animal does not go back to where it was before that', () => {
  const w = world({ seed: 23 })
  try {
    const phones = gather(w, ['Ann', 'Bo']), [ann, bo] = phones, { me } = bo
    run(w, phones, 10 + TIMES.countdown / 1000)
    const kept = JSON.stringify({ code: 'ABCD', token: w.game.s.people.find((p) => p.id === me).token })
    globalThis.localStorage = { getItem: () => kept, setItem() {}, removeItem() {} }
    bo.client.ws.onclose = undefined
    bo.client.ws.cut()
    bo.close()
    run(w, [ann], 4) // the page loads
    const again = new Phone('Bo'), now = [ann, again]
    run(w, now, 0.5)
    assert.equal(again.me, me)
    again.client.ws.hang()
    run(w, [ann], 6) // nothing gets through while the track is built
    again.open()
    again.picture()
    run(w, [ann], 3) // and it hangs once more, on its first picture
    run(w, now, 0.1) // a few pictures come before the letters are read
    const reached = ann.racers[ann.index(me)].s
    again.client.ws.wake()
    run(w, now, 0.6)
    for (const p of now) assert.ok(p.racers[p.index(me)].s > reached - 1, `${p.name} saw it go back from ${reached.toFixed(1)} to ${p.racers[p.index(me)].s.toFixed(1)} m`)
    run(w, now, 2.4)
    const i = ann.index(me)
    assert.ok(ann.racers[i].remote && !again.racers[i].remote)
    assert.ok(again.racers[i].s > 12 && Math.abs(ann.racers[i].s - again.racers[i].s) < 1.2, `${ann.racers[i].s} and ${again.racers[i].s}`)
    assert.ok(run(w, now, 140, finished(w)))
    run(w, now, 0.5)
    assert.deepEqual(order(ann), order(again))
    assert.ok(ann.jump.most < 0.5, JSON.stringify(ann.jump))
    now.forEach((p) => p.close())
  } finally { delete globalThis.localStorage; w.end() }
})

for (const [how, go] of [['presses Leave', (p) => p.client.leave()], ['loses the line', (p) => { p.client.ws.onclose = undefined; p.client.ws.cut() }], ['falls asleep', (p) => { p.asleep = true }]])
  test(`the host ${how}: the next one drives the bots on, without a jump`, () => {
    const w = world({ seed: 31 })
    try {
      const phones = gather(w, ['Ann', 'Bo', 'Cy']), [ann, bo, cy] = phones, left = ann.me
      run(w, phones, 11 + TIMES.countdown / 1000)
      const before = bo.racers.map((r) => r.s), rest = [bo, cy]
      go(ann)
      const still = how === 'falls asleep' ? phones : rest
      run(w, still, 4.5)
      assert.equal(w.game.s.host, bo.me)
      assert.equal(bo.racers.filter((r) => !r.remote).length, 4, 'two bots, the old host and me')
      bo.racers.forEach((r, i) => assert.ok(r.s > before[i] + 2, `racer ${i} stood still: ${before[i].toFixed(1)} to ${r.s.toFixed(1)} m`))
      if (how === 'presses Leave') assert.ok(quit(bo.room.players.find((p) => p.id === left)))
      assert.ok(run(w, still, 140, finished(w)))
      run(w, still, 0.5)
      assert.deepEqual(order(bo), order(cy))
      assert.ok(bo.room.results.every((r) => r.time > 0), 'all were driven home')
      for (const p of rest) assert.ok(p.jump.most < 0.5, `${p.name}: ${JSON.stringify(p.jump)}`)
      phones.forEach((p) => p.close())
    } finally { w.end() }
  })

test('a race whose picture had to start again goes on where it was, bots too', () => {
  const w = world({ seed: 53 })
  try {
    const phones = gather(w, ['Ann', 'Bo']), [ann, bo] = phones
    run(w, phones, 10 + TIMES.countdown / 1000)
    const before = ann.racers.map((r) => r.s)
    ann.close()
    run(w, [bo], 0.8) // too short for anybody to take over
    ann.open()
    run(w, phones, 0.3)
    ann.racers.forEach((r, i) => assert.ok(Math.abs(r.s - before[i]) < 4 && r.s > before[i] - 0.5, `racer ${i}: ${before[i].toFixed(1)} and then ${r.s.toFixed(1)} m`))
    assert.ok(bo.jump.most < 0.5, JSON.stringify(bo.jump))
    phones.forEach((p) => p.close())
  } finally { w.end() }
})

test('somebody who comes in the middle watches: everybody is where the others see them', () => {
  const w = world({ seed: 41 })
  try {
    const phones = gather(w, ['Ann', 'Bo'])
    run(w, phones, 9 + TIMES.countdown / 1000)
    const eve = new Phone('Eve'), all = [...phones, eve]
    run(w, all, 0.5)
    eve.open()
    assert.equal(eve.link.me, -1)
    run(w, all, 0.06) // its very first pictures
    eve.racers.forEach((r, i) => assert.ok(Math.abs(r.s - phones[0].racers[i].s) < 1.5, `racer ${i} is at once on the right stretch: ${r.s.toFixed(1)} and ${phones[0].racers[i].s.toFixed(1)} m`))
    run(w, all, 1)
    eve.racers.forEach((r, i) => {
      assert.ok(r.remote)
      assert.ok(Math.abs(r.s - phones[0].racers[i].s) < 1.2, `racer ${i}: ${r.s.toFixed(1)} and ${phones[0].racers[i].s.toFixed(1)} m`)
    })
    all.forEach((p) => p.close())
  } finally { w.end() }
})
