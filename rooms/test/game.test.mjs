// The rules of a room on a fake clock. No network, no waiting.
import { pace } from '../src/guess.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Game, TIMES, fresh } from '../src/game.ts'
import cast from '../src/cast.json' with { type: 'json' }
import { encodePose } from '../../web/src/room.ts'
import { closeness } from '../../shared/near.ts'
import library from '../src/doodles.json' with { type: 'json' }

const { doodles } = library

const ink = [{ color: '#263544', size: 9, points: [10, 10, 200, 200] }]
const words = ['zebra', 'teapot', 'octopus', 'giraffe', 'tractor']
const hex = (n) => String(n).repeat(32).slice(0, 32)

function table(seed = 7) {
  let now = 1_000_000
  const sent = [] // everything any client was sent: { to, msg }
  const warm = []
  const poses = []
  const asleep = new Set() // phones that do not even ping
  let pinged = now
  const random = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647)
  const io = {
    now: () => now,
    random,
    send: (to, msg) => sent.push({ to, msg: JSON.parse(JSON.stringify(msg)) }),
    pose: (data, from) => poses.push({ data, from }),
    warm: (kind, count) => warm.push({ kind, count, at: now }),
    drop: (id) => game.left(id),
  }
  let game = new Game(fresh('ABCD', now), {}, io)
  function settle() {
    game.tick()
    if (game.dirty) {
      game.dirty = false
      for (const p of game.s.people) if (p.connected) io.send(p.id, { t: 'state', room: game.view(p.id), now })
    }
  }
  /** Move the clock the way the alarm does: stop at everything that is due. */
  function wait(ms) {
    const end = now + ms
    for (let i = 0; ; i++) {
      assert.ok(i < 5000, 'the alarm is spinning')
      const due = Math.min(game.due() ?? Infinity, pinged + 10000)
      if (game.closed || due > end) break
      now = Math.max(now, due)
      if (now >= pinged + 10000) {
        pinged = now
        for (const p of game.s.people) if (!asleep.has(p.id)) game.message(p.id, { t: 'ping', at: now })
      }
      settle()
    }
    now = end
    settle()
  }
  const say = (id, msg) => (game.message(id, msg), settle())
  const join = (name, token) => {
    const got = game.join(name, token)
    settle()
    return got
  }
  const pose = (id, seat, time = (now - game.s.raceStartsAt) / 1000, falls = 0) => {
    const index = game.s.seats.findIndex((x) => x.id === seat)
    game.pose(id, encodePose({ index, gear: 1, falls, stamina: 1, time, qpos: [time, 0, 1, 1, 0, 0, 0] }))
    settle()
  }
  /** What hibernation does: only what was saved is left. */
  const nap = () => (game = new Game(structuredClone(game.s), structuredClone(game.strokes), io))
  return { get game() { return game }, nap, asleep, sent, warm, poses, wait, say, join, pose, settle, now: () => now }
}

function friends(n, seed) {
  const t = table(seed)
  t.ids = Array.from({ length: n }, (_, i) => t.join('Kid ' + (i + 1)).person.id)
  return t
}

/** Lobby to the first doodle, everybody drawing. */
function toReveal(t, draw = t.ids) {
  t.say(t.game.s.host, { t: t.game.s.phase === 'podium' ? 'next' : 'start' })
  t.wait(TIMES.riddle)
  assert.equal(t.game.s.phase, 'draw')
  for (const id of draw) {
    t.say(id, { t: 'stroke' })
    t.say(id, { t: 'drawn', creatureId: hex(t.ids.indexOf(id) + 1), answer: words[t.ids.indexOf(id)], strokes: ink })
  }
  if (draw.length < t.ids.length) t.wait(TIMES.draw + TIMES.grace)
  assert.equal(t.game.s.phase, 'reveal')
}

function toRace(t, draw) {
  toReveal(t, draw)
  for (const id of t.ids) t.say(id, { t: 'ready' })
  for (let i = 0; i < 400 && t.game.s.phase === 'reveal'; i++) t.wait(500)
  assert.equal(t.game.s.phase, 'race')
}

/** Everybody drives for `seconds`; ids in `quiet` send nothing. */
function drive(t, seconds, quiet = []) {
  for (let i = 0; i < seconds * 5 && t.game.s.phase === 'race'; i++) {
    t.wait(200)
    if (t.game.s.phase !== 'race' || t.now() < t.game.s.raceStartsAt) continue
    for (const p of t.game.s.people.filter((p) => p.connected && !quiet.includes(p.id)))
      for (const seat of t.game.s.seats)
        if (seat.id === p.id ? !seat.taken : p.id === t.game.s.host && (seat.bot || seat.taken)) t.pose(p.id, seat.id)
  }
}

const norm = (text) => text.toLowerCase().replace(/[^a-z]/g, '')

/** Replays every message in order. Until a doodle's `answer` has been published, its answer may not appear anywhere. */
function scan(sent, answers) {
  const open = new Map() // artist -> answer already public
  let doodles = 0
  for (const { msg } of sent) {
    if (msg.t === 'state' && msg.room.doodle) {
      const d = msg.room.doodle
      if (d.answer) open.set(d.artist, true)
      else if (!open.has(d.artist)) open.set(d.artist, false)
      doodles++
    }
    const copy = structuredClone(msg)
    if (copy.room) delete copy.room.riddle // the riddle's own text is public
    if (copy.room?.doodle?.answer) delete copy.room.doodle.answer
    const text = norm(JSON.stringify(copy))
    for (const [artist, answer] of answers()) if (open.get(artist) === false) assert.ok(!text.includes(norm(answer)), `${answer} leaked in ${JSON.stringify(copy).slice(0, 400)}`)
  }
  assert.ok(doodles > 0)
}

test('codes, names and full rooms', () => {
  const t = table()
  assert.equal(t.join('   ').error, 'name')
  assert.equal(t.join(5).error, 'name')
  const long = t.join('\u202e  A  very\nlong name indeed ')
  assert.equal(long.person.name, 'A very long')
  for (let i = 0; i < 4; i++) assert.ok(t.join('Kid').person)
  assert.equal(t.join('Late').error, 'full')
  assert.equal(t.join('', long.person.token).person.id, long.person.id, 'a full room still lets its own people back')
  assert.ok(!JSON.stringify(t.sent).includes(long.person.token), 'nobody else sees a token')
})

test('only the host starts, and bots fill the row with no repeats', () => {
  const t = friends(2)
  t.say(t.ids[1], { t: 'start' })
  assert.equal(t.game.s.phase, 'lobby')
  t.say(t.ids[0], { t: 'start' })
  assert.equal(t.game.s.phase, 'riddle')
  const room = t.game.view(t.ids[0])
  assert.equal(room.players.length, 5)
  const bots = room.players.filter((p) => p.bot)
  assert.equal(bots.length, 3)
  for (const b of bots) assert.ok(b.skill >= 0.5 && b.skill <= 0.95)
  assert.equal(new Set(t.game.s.seats.filter((x) => x.bot).map((x) => x.creatureId)).size, 3)
  assert.ok(bots.every((b) => b.creatureId === undefined && b.points === 0), 'a bot id names its animal, so it stays hidden')
  assert.equal(room.phaseEndsAt, t.now() + 6000)
  t.wait(6000)
  assert.equal(t.game.s.phase, 'draw')
  assert.equal(t.game.view(t.ids[0]).phaseEndsAt, t.now() + 90000)
})

test('blank paper gets a bot animal; a late but started drawing has a few seconds', () => {
  const t = friends(3)
  t.say(t.ids[0], { t: 'start' })
  t.wait(TIMES.riddle)
  const [a, b, c] = t.ids
  t.say(a, { t: 'drawn', creatureId: hex(1), answer: 'zebra', strokes: ink })
  t.say(b, { t: 'stroke' })
  t.wait(TIMES.draw + 2000)
  assert.equal(t.game.s.phase, 'draw', 'waits for the drawing on its way')
  t.say(b, { t: 'drawn', creatureId: hex(2), answer: 'teapot', strokes: ink })
  assert.equal(t.game.s.phase, 'reveal')
  const blank = t.game.s.seats.find((x) => x.id === c)
  assert.ok(cast.bots.some((x) => Object.values(x.ids).includes(blank.creatureId)))
  assert.equal(blank.own, false)
  assert.equal(t.game.s.seats.find((x) => x.id === b).own, true)
})

test('a drawing nobody could train still gets guessed, and its artist drives a bot animal', () => {
  const t = friends(2)
  t.say(t.ids[0], { t: 'start' })
  t.wait(TIMES.riddle)
  t.say(t.ids[0], { t: 'drawn', creatureId: '', answer: 'zebra', strokes: ink })
  t.say(t.ids[1], { t: 'drawn', creatureId: hex(2), answer: 'teapot', strokes: ink })
  const seat = t.game.s.seats.find((x) => x.id === t.ids[0])
  assert.equal(seat.own, false)
  assert.ok(seat.creatureId)
  assert.ok([t.game.s.show.artist, ...t.game.s.queue].includes(t.ids[0]))
})

test('a doodle named in another alphabet can be guessed; one named with an emoji is not shown', () => {
  const t = friends(2)
  t.say(t.ids[0], { t: 'start' })
  t.wait(TIMES.riddle)
  t.say(t.ids[0], { t: 'drawn', creatureId: hex(1), answer: 'кошка', strokes: ink })
  t.say(t.ids[1], { t: 'drawn', creatureId: hex(2), answer: '🐱', strokes: ink })
  assert.equal(t.game.s.seats.find((x) => x.id === t.ids[1]).answer, undefined)
  for (let i = 0; i < 400 && t.game.s.show?.artist !== t.ids[0]; i++) t.wait(500)
  assert.equal(t.game.s.show.artist, t.ids[0])
  t.wait(Math.max(0, t.game.s.show.startsAt - t.now()))
  t.say(t.ids[1], { t: 'guess', text: 'Кошка' })
  assert.deepEqual(t.game.s.show.solved, [t.ids[1]])
})

test('reveal: timing, points, no answer leaks', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const t = friends(1 + (seed % 5), seed)
    toReveal(t)
    const total = new Map()
    const seen = []
    for (let i = 0; i < 2000 && (t.game.s.show || t.game.s.queue.length); i++) {
      const show = t.game.s.show
      if (show && !show.over) {
        if (seen.at(-1) !== show.artist) {
          seen.push(show.artist)
          assert.equal(show.endsAt - show.startsAt, TIMES.redraw + TIMES.guess)
          const answer = t.game.s.seats.find((x) => x.id === show.artist).answer
          const others = t.ids.filter((id) => id !== show.artist)
          if (t.ids.includes(show.artist)) t.say(show.artist, { t: 'guess', text: answer }) // telling on yourself does nothing
          for (const id of others) {
            t.say(id, { t: 'guess', text: 'a wild guess' })
            // Shouting every answer in play, own ones included, must not reach the others.
            for (const seat of t.game.s.seats) if (seat.answer && seat.answer !== answer) t.say(id, { t: 'guess', text: `it is ${seat.answer}!` })
            t.say(id, { t: 'guess', text: answer.slice(0, -1) + 'q' })
          }
          assert.deepEqual(t.game.s.show.solved, [])
          if (others.length) {
            t.say(others[0], { t: 'guess', text: answer.toUpperCase() })
            assert.deepEqual(t.game.s.show.solved, [others[0]])
            total.set(others[0], (total.get(others[0]) ?? 0) + 1)
          }
        }
      }
      t.wait(250)
    }
    assert.equal(new Set(seen).size, seen.length, 'one doodle at a time, each once')
    assert.ok(seen.length >= 4, `enough to guess, saw ${seen.length}`)
    if (t.ids.length === 1) assert.ok(!seen.includes(t.ids[0]), 'nobody could guess it')
    else for (const id of t.ids) assert.ok(seen.includes(id))
    scan(t.sent, () => t.game.s.seats.filter((x) => x.answer).map((x) => [x.id, x.answer]))
    const right = t.sent.filter((x) => x.msg.t === 'guess' && x.msg.right)
    assert.ok(t.ids.length === 1 || right.length)
    assert.ok(right.every((x) => x.msg.text === ''))
    for (const [id] of total) assert.ok(t.game.s.people.find((p) => p.id === id).points > 0)
  }
})

test('the artist earns 25 for each person who guesses, and a solved doodle ends early', () => {
  const t = friends(3)
  toReveal(t)
  while (!t.ids.includes(t.game.s.show?.artist) || t.game.s.show.over) t.wait(250)
  const { artist, endsAt } = t.game.s.show
  const answer = t.game.s.seats.find((x) => x.id === artist).answer
  const before = t.game.s.people.find((p) => p.id === artist).points
  for (const id of t.ids) t.say(id, { t: 'guess', text: answer })
  assert.equal(t.game.s.people.find((p) => p.id === artist).points, before + 50)
  assert.ok(t.now() < endsAt)
  assert.equal(t.game.view(t.ids[0]).doodle.answer, answer)
  assert.equal(t.game.view(t.ids[0]).doodle.endsAt, t.now())
})

test('others learn a creature id only when its doodle is over; its owner always knows', () => {
  const t = friends(2)
  toReveal(t)
  while (t.game.s.queue.length || !t.game.s.show?.over) {
    for (const id of t.ids) {
      const waiting = [...t.game.s.queue, ...(t.game.s.show && !t.game.s.show.over ? [t.game.s.show.artist] : [])]
      for (const p of t.game.view(id).players) {
        if (p.id === id) assert.ok(p.creatureId)
        else if (waiting.includes(p.id)) assert.equal(p.creatureId, undefined)
        if (!p.bot) assert.equal(p.drawn, true)
      }
    }
    t.wait(500)
  }
  assert.ok(t.game.view(t.ids[0]).players.every((p) => p.creatureId))
})

test('the race waits 20 s for clay, then goes without it', () => {
  const t = friends(2)
  toReveal(t)
  t.say(t.ids[0], { t: 'ready' })
  t.say(t.ids[1], { t: 'ready', clay: false })
  while (t.game.s.show || t.game.s.queue.length) t.wait(100)
  const last = t.game.s.guessedAt
  while (t.game.s.phase === 'reveal') t.wait(100)
  assert.ok(Math.abs(t.now() - (last + 20000)) <= 100)
  assert.equal(t.game.s.seats.find((x) => x.id === t.ids[1]).own, true, 'races its own animal, puffed')
  assert.equal(t.game.view(t.ids[0]).players.find((p) => p.id === t.ids[1]).ready, false)
  t.say(t.ids[1], { t: 'ready' })
  assert.equal(t.game.view(t.ids[0]).players.find((p) => p.id === t.ids[1]).ready, true, 'clay arrives mid-race')
})

test('clay that is ready early means no wait; training 90 s late means a bot animal', () => {
  const t = friends(2)
  toReveal(t)
  const drawn = t.now()
  t.say(t.ids[0], { t: 'ready' })
  while (t.game.s.phase === 'reveal') t.wait(100)
  assert.ok(Math.abs(t.now() - (drawn + 90000)) <= 100)
  assert.equal(t.game.s.seats.find((x) => x.id === t.ids[1]).own, false)
  assert.equal(t.game.s.seats.find((x) => x.id === t.ids[0]).own, true)

  const quick = friends(2)
  toReveal(quick)
  for (const id of quick.ids) quick.say(id, { t: 'ready' })
  while (quick.game.s.show || quick.game.s.queue.length) quick.wait(100)
  quick.wait(100)
  assert.equal(quick.game.s.phase, 'race')
})

test('machines wake only for people who draw', () => {
  const t = friends(3)
  t.say(t.ids[0], { t: 'stroke' })
  t.wait(20000)
  t.say(t.ids[0], { t: 'start' })
  t.say(t.ids[0], { t: 'stroke' })
  t.wait(TIMES.riddle)
  assert.deepEqual(t.warm, [], 'nothing in the lobby or on the riddle')
  t.wait(10000)
  t.say(t.ids[0], { t: 'stroke' })
  t.say(t.ids[1], { t: 'stroke' })
  const first = t.now()
  assert.deepEqual(t.warm, [{ kind: 'clay', count: undefined, at: first }])
  t.wait(79999)
  assert.deepEqual(t.warm.slice(1), [
    { kind: 'clay', count: undefined, at: first + 45000 },
    { kind: 'training', count: 3, at: t.game.s.endsAt - 30000 },
  ])

  const early = friends(2)
  early.say(early.ids[0], { t: 'start' })
  early.wait(TIMES.riddle)
  early.say(early.ids[0], { t: 'stroke' })
  early.say(early.ids[0], { t: 'drawn', creatureId: hex(1), answer: 'zebra', strokes: ink })
  assert.deepEqual(early.warm.map((x) => x.kind), ['clay', 'training'])
  early.say(early.ids[1], { t: 'drawn', creatureId: hex(2), answer: 'teapot', strokes: ink })
  early.wait(60000)
  assert.equal(early.warm.length, 2, 'no more calls once everybody is done')

  const idle = friends(2)
  idle.say(idle.ids[0], { t: 'start' })
  idle.wait(TIMES.riddle + TIMES.draw + 1000)
  assert.deepEqual(idle.warm, [])
  assert.notEqual(idle.game.s.phase, 'draw')
})

test('race: poses go to the others, with the index checked', () => {
  const t = friends(2)
  toRace(t)
  t.wait(TIMES.countdown + 1000)
  const [host, guest] = t.ids
  const bot = t.game.s.seats.find((x) => x.bot).id
  const count = () => t.poses.length
  t.pose(guest, guest)
  assert.equal(count(), 1)
  assert.equal(t.poses[0].from, guest)
  t.pose(guest, host)
  t.pose(guest, bot)
  t.pose(host, guest)
  assert.equal(count(), 1, 'not yours to move')
  t.pose(host, bot)
  assert.equal(count(), 2)
  t.pose(guest, guest, 500)
  assert.equal(count(), 2, 'from the future')
  t.game.pose(guest, new ArrayBuffer(7))
  t.game.pose(guest, new ArrayBuffer(10))
  t.game.pose(guest, new ArrayBuffer(400))
  t.game.pose(guest, encodePose({ index: t.game.s.seats.findIndex((x) => x.id === guest), gear: 0, falls: 0, stamina: 1, time: 1, qpos: [1, 2, 3] })) // no body has so few numbers
  const broken = encodePose({ index: t.game.s.seats.findIndex((x) => x.id === guest), gear: 0, falls: 0, stamina: 1, time: 1, qpos: [NaN] })
  t.game.pose(guest, broken)
  assert.equal(count(), 2)
})

test('3 s of silence hands an animal to the host, and a pose takes it back', () => {
  const t = friends(3)
  toRace(t)
  const [host, a, b] = t.ids
  t.wait(TIMES.countdown)
  drive(t, 5)
  assert.ok(t.game.s.seats.every((x) => !x.taken))
  drive(t, 2.6, [a])
  assert.equal(t.game.s.seats.find((x) => x.id === a).taken, false)
  drive(t, 0.8, [a])
  assert.equal(t.game.s.seats.find((x) => x.id === a).taken, true)
  const off = t.sent.filter((x) => x.msg.t === 'takeover')
  assert.deepEqual([...new Set(off.map((x) => x.to))].sort(), [...t.ids].sort())
  drive(t, 2, [a])
  t.pose(a, a, 6)
  assert.equal(t.game.s.seats.find((x) => x.id === a).taken, true, 'a pose from before the nap would jump backwards')
  t.pose(a, a)
  assert.equal(t.game.s.seats.find((x) => x.id === a).taken, false)
  assert.deepEqual(t.sent.filter((x) => x.msg.t === 'takeover').at(-1).msg, { t: 'takeover', player: a, on: false })
  assert.equal(t.game.s.host, host)
  assert.ok(b)
})

test('the host going silent or leaving makes the longest-connected person host', () => {
  const t = friends(3)
  toRace(t)
  const [host, a] = t.ids
  t.wait(TIMES.countdown)
  drive(t, 2)
  drive(t, 3.4, [host])
  assert.equal(t.game.s.host, a)
  assert.equal(t.game.s.seats.find((x) => x.id === host).taken, true)

  const lobby = friends(3)
  lobby.game.left(lobby.ids[0])
  lobby.settle()
  assert.equal(lobby.game.s.host, lobby.ids[0], 'a short blip changes nothing')
  lobby.wait(TIMES.away)
  assert.equal(lobby.game.s.host, lobby.ids[1])
})

test('impossible finish times are refused, and the row is ranked by the shared clock', () => {
  const t = friends(2)
  toRace(t)
  const [host, guest] = t.ids
  const bots = t.game.s.seats.filter((x) => x.bot).map((x) => x.id)
  const seat = (id) => t.game.s.seats.find((x) => x.id === id)
  t.wait(TIMES.countdown)
  drive(t, 20)
  const clock = () => (t.now() - t.game.s.raceStartsAt) / 1000
  for (const time of [2, clock() + 5, -1, NaN, '9', undefined]) t.say(guest, { t: 'finish', time, falls: 0 })
  t.say(guest, { t: 'finish', time: clock(), falls: 0, player: bots[0] })
  assert.ok(t.game.s.seats.every((x) => !x.finish))
  t.say(host, { t: 'finish', time: clock() - 0.2, falls: 1, player: bots[0] })
  assert.ok(Math.abs(seat(bots[0]).finish.time - (clock() - 0.2)) < 1e-6)
  t.say(guest, { t: 'finish', time: 8, falls: 2 })
  assert.ok(seat(guest).finish.time > clock() - 2, 'a claim far in the past counts from about now')
  t.say(host, { t: 'finish', time: clock(), falls: 7 })
  const lastHuman = t.now()
  drive(t, 60)
  assert.equal(t.game.s.phase, 'podium')
  const { results } = t.game.view(host)
  assert.deepEqual(results.map((r) => r.player).slice(0, 3), [guest, bots[0], host].sort((x, y) => seat(x).finish.time - seat(y).finish.time))
  assert.deepEqual(results.map((r) => r.place), [1, 2, 3, 4, 5])
  assert.ok(results.slice(3).every((r) => r.time === null))
  assert.ok(results.filter((r) => bots.includes(r.player)).every((r) => r.points === 0), 'bots take a place, not points')
  assert.ok(t.game.s.awards.some((x) => x.kind === 'falls' && x.player === host))
  assert.ok(lastHuman)
})

test('a race ends 30 s after the last human, and at 120 s at the latest', () => {
  const t = friends(1)
  toRace(t)
  t.wait(TIMES.countdown)
  drive(t, 10)
  t.say(t.ids[0], { t: 'finish', time: 10, falls: 0 })
  const done = t.now()
  while (t.game.s.phase === 'race') drive(t, 0.2)
  assert.ok(Math.abs(t.now() - done - 30000) <= 200)

  const slow = friends(1)
  toRace(slow)
  const start = slow.game.s.raceStartsAt
  while (slow.game.s.phase === 'race') drive(slow, 0.2)
  assert.ok(Math.abs(slow.now() - start - 120000) <= 200)
})

function finishAll(t) {
  t.wait(Math.max(0, t.game.s.raceStartsAt - t.now()))
  drive(t, 10)
  for (const seat of t.game.s.seats) {
    drive(t, 0.4)
    t.say(seat.bot ? t.game.s.host : seat.id, { t: 'finish', time: (t.now() - t.game.s.raceStartsAt) / 1000, falls: 0, ...(seat.bot ? { player: seat.id } : {}) })
  }
  assert.equal(t.game.s.phase, 'podium')
}

test('votes, three rounds, a champion, and back to the lobby', () => {
  const t = friends(3)
  const courses = []
  for (let round = 1; round <= 3; round++) {
    toRace(t)
    assert.equal(t.game.s.round, round)
    courses.push(t.game.s.courseId)
    finishAll(t)
    const [a, b, c] = t.ids
    const before = t.game.s.people.find((p) => p.id === a).points
    assert.equal(t.game.view(a).voting, true)
    t.say(a, { t: 'vote', player: a })
    assert.deepEqual(t.game.s.votes, {}, 'not for yourself')
    t.say(a, { t: 'vote', player: b })
    t.say(b, { t: 'vote', player: a })
    t.say(c, { t: 'vote', player: a })
    assert.equal(t.game.s.people.find((p) => p.id === a).points, before + 100)
    assert.ok(t.game.view(a).awards.some((x) => x.kind === 'votes' && x.player === a))
    assert.equal(t.game.view(a).voting, undefined, 'closed once everybody has voted')
    t.say(c, { t: 'vote', player: b })
    assert.equal(t.game.s.people.find((p) => p.id === b).points, t.game.s.people.find((p) => p.id === b).points)
  }
  assert.equal(new Set(courses).size, 3)
  t.say(t.ids[0], { t: 'next' })
  assert.equal(t.game.s.phase, 'champion')
  const room = t.game.view(t.ids[0])
  assert.ok(room.players.filter((p) => p.bot).every((p) => p.points === 0), 'a bot is never the champion')
  assert.ok(room.players.some((p) => p.points > 0))
  t.say(t.ids[0], { t: 'next' })
  assert.equal(t.game.s.phase, 'lobby')
  assert.ok(t.game.view(t.ids[0]).players.every((p) => p.points === 0))
})

test('a room that napped in any phase carries on where it was', () => {
  const t = friends(2)
  const seen = new Set()
  t.say(t.ids[0], { t: 'start' })
  for (let i = 0; i < 4000 && t.game.s.phase !== 'champion'; i++) {
    const { phase, round } = t.game.s
    if (!seen.has(round + phase)) {
      seen.add(round + phase)
      const before = JSON.stringify(t.game.view(t.ids[1]))
      t.nap()
      assert.equal(JSON.stringify(t.game.view(t.ids[1])), before)
    }
    if (phase === 'draw') for (const [n, id] of t.ids.entries()) t.say(id, { t: 'drawn', creatureId: hex(n + 1), answer: words[n], strokes: ink })
    if (phase === 'reveal') for (const id of t.ids) t.say(id, { t: 'ready' })
    if (phase === 'race') finishAll(t)
    else t.wait(500)
  }
  assert.equal(seen.size, 3 * 5, 'five phases in each of three rounds')
  assert.ok(t.game.view(t.ids[0]).players.some((p) => p.points > 0))
})

test('a restart mid-race does not hand every animal over at once', () => {
  const t = friends(3)
  toRace(t)
  t.wait(TIMES.countdown)
  drive(t, 10)
  t.nap()
  t.settle()
  assert.ok(t.game.s.seats.every((x) => !x.taken))
  assert.equal(t.game.s.host, t.ids[0])
})

test('the podium moves on by itself', () => {
  const t = friends(2)
  toRace(t)
  finishAll(t)
  t.wait(TIMES.podium)
  assert.equal(t.game.s.phase, 'riddle')
  assert.equal(t.game.s.round, 2)
})

test('joining mid-round means watching, then playing', () => {
  const t = friends(2)
  toReveal(t)
  const late = t.join('Late').person
  assert.ok(!t.game.view(late.id).players.some((p) => p.id === late.id))
  assert.equal(t.game.view(late.id).players.length, 5)
  t.say(late.id, { t: 'guess', text: 'zebra' })
  assert.equal(late.points, 0)
  for (const id of t.ids) t.say(id, { t: 'ready' })
  while (t.game.s.phase === 'reveal') t.wait(500)
  finishAll(t)
  t.say(t.ids[0], { t: 'next' })
  assert.ok(t.game.view(late.id).players.some((p) => p.id === late.id))
  assert.equal(t.game.view(late.id).players.length, 5)
})

test('points survive a drop between rounds', () => {
  const t = friends(2)
  toRace(t)
  finishAll(t)
  const gone = t.game.s.people.find((p) => p.id === t.ids[1])
  const { points, token } = gone
  assert.ok(points > 0)
  t.game.left(gone.id)
  t.say(t.ids[0], { t: 'next' })
  assert.ok(!t.game.s.seats.some((x) => x.id === gone.id))
  assert.equal(t.join('', token).person.points, points)
})

test('an empty room closes after 2 minutes, not before', () => {
  const t = friends(2)
  for (const id of t.ids) t.game.left(id)
  t.wait(119000)
  assert.ok(!t.game.closed)
  const back = t.join('Back').person.id
  t.wait(5 * 60000)
  assert.ok(!t.game.closed, 'somebody came back')
  t.game.left(back)
  t.wait(120000)
  assert.ok(t.game.closed)
  assert.equal(t.game.due(), null)
})

test('a phone that vanished without a goodbye is let go', () => {
  const t = friends(2)
  t.asleep.add(t.ids[0])
  t.wait(100000)
  assert.equal(t.game.s.people.find((p) => p.id === t.ids[0])?.connected ?? false, false)
  assert.equal(t.game.s.host, t.ids[1])
})

test('strange messages change nothing', () => {
  const t = friends(2)
  toReveal(t)
  const before = JSON.stringify(t.game.s)
  const junk = [null, 5, 'x', [], {}, { t: 'nope' }, { t: '__proto__' }, { t: 'constructor' }, { t: 'guess' }, { t: 'guess', text: {} }, { t: 'vote', player: '__proto__' }, { t: 'react', emoji: '<b>' }, { t: 'react', emoji: '🐪' }, { t: 'toss', target: 'x' }, { t: 'drawn' }, { t: 'finish' }, { t: 'next' }, { t: 'start' }]
  const sent = t.sent.length
  for (const m of junk) t.say(t.ids[1], m)
  assert.equal(JSON.stringify(t.game.s), before)
  assert.equal(t.sent.length, sent)
  t.say(t.ids[1], { t: 'react', emoji: '😂' })
  assert.equal(t.sent.length, sent + 2)
})

test('drawings are cleaned and kept under 30 KB', () => {
  const t = friends(2)
  t.say(t.ids[0], { t: 'start' })
  t.wait(TIMES.riddle)
  const huge = Array.from({ length: 50 }, () => ({ color: 'url(x)', size: 1e9, points: Array.from({ length: 1001 }, (_, i) => i * 7.7 - 50), extra: 'x' }))
  t.say(t.ids[0], { t: 'drawn', creatureId: hex(1), answer: 'zebra' + 'a'.repeat(100), strokes: huge })
  const kept = t.game.strokes[t.ids[0]]
  assert.ok(JSON.stringify(kept).length <= 30000 && kept.length > 1)
  for (const s of kept) {
    assert.deepEqual(Object.keys(s), ['color', 'size', 'points'])
    assert.match(s.color, /^#/)
    assert.ok(s.size <= 80 && s.points.length % 2 === 0)
    assert.ok(s.points.every((p) => Number.isInteger(p) && p >= 0 && p <= 512))
  }
  assert.ok(t.game.s.seats.find((x) => x.id === t.ids[0]).answer.length <= 24)
})

// ---------- Guess the Doodle as its own game ----------
const STEP = TIMES.step
const stepAt = (index) => Math.round(STEP * pace(index)) // later doodles go faster
const stepOf = (t) => stepAt(t.game.s.show.index)
const at = (t) => doodles[t.game.s.show.artist.slice(1)] // the ready-made drawing on show
const points = (t, id) => t.game.s.people.find((p) => p.id === id).points
/** A match with n people, at its first doodle. */
function match(n, seed) {
  const t = friends(n, seed)
  t.say(t.ids[0], { t: 'start', mode: 'guess' })
  assert.equal(t.game.s.phase, 'reveal')
  return t
}
/** To the start of the next doodle, or to the end screen. */
function nextDoodle(t) {
  const { index } = t.game.s.show
  while (t.game.s.phase === 'reveal' && t.game.s.show?.index === index) t.wait(100)
}
/** Goes on until a doodle fits. */
function find(t, fits) {
  for (let i = 0; i < 500; i++) {
    if (t.game.s.phase === 'podium') t.say(t.game.s.host, { t: 'start' })
    if (fits(at(t))) return at(t)
    nextDoodle(t)
  }
  assert.fail('no such doodle')
}

test('the ready-made drawings: enough, readable in five steps, and a program names about 70% of them', () => {
  assert.equal(doodles.length, 600)
  assert.equal(new Set(doodles.map((d) => d.answer)).size, 100)
  assert.equal(new Set(doodles.map((d) => d.key)).size, 600)
  for (const d of doodles) {
    assert.ok(['easy', 'medium', 'hard'].includes(d.level))
    assert.equal(d.steps.length, 5)
    assert.ok(d.steps.every((n, i) => n > (d.steps[i - 1] ?? 0)), d.key)
    assert.equal(d.steps[4], d.strokes.length)
    assert.ok(d.strokes.every((s) => s.length >= 2 && s.length % 2 === 0 && s.every((x) => Number.isInteger(x) && x >= 0 && x <= 512)), d.key)
    assert.equal(d.thoughts.length, 5)
    d.thoughts.forEach((x, i) => assert.equal(closeness(x, d.answer) === 100, i >= d.right, `${d.answer}: ${x}`))
  }
  const share = doodles.filter((d) => d.right < 5).length / 600
  assert.ok(share > 0.65 && share < 0.75, `right ${share}`)
  assert.ok(JSON.stringify(doodles).length < 900 * 1024)
})

test('hints: only blanks at first, a letter at 60%, another at 80%, never more than a third', () => {
  const t = friends(2)
  t.say(t.ids[0], { t: 'start' })
  t.wait(TIMES.riddle)
  for (const [i, id] of t.ids.entries()) t.say(id, { t: 'drawn', creatureId: hex(i + 1), answer: ['ice cream', 'Fat cat'][i], strokes: ink })
  while (t.game.s.show) {
    const { artist, startsAt } = t.game.s.show
    const { answer } = t.game.s.seats.find((x) => x.id === artist)
    const hint = () => t.game.view(t.ids[0]).doodle.hint
    const blank = answer.replace(/\w/g, '_')
    const third = Math.floor(answer.replace(/\W/g, '').length / 3)
    const open = () => hint().replace(/[_\W]/g, '').length
    t.wait(startsAt + 10199 - t.now())
    assert.equal(hint(), blank)
    t.wait(1)
    assert.equal(hint(), answer[0] + blank.slice(1), 'the first letter at 60% of 17 s')
    t.wait(3399)
    assert.equal(open(), 1)
    t.wait(1)
    assert.equal(open(), Math.min(2, third))
    assert.ok([...hint()].every((c, k) => c === '_' || c === answer[k]))
    nextDoodle(t)
  }
  const short = match(1)
  for (let i = 0; i < 10; i++) {
    const { answer } = at(short)
    short.wait(5 * stepOf(short) - 1)
    const { hint } = short.game.view(short.ids[0]).doodle
    assert.equal(hint.length, answer.length)
    assert.ok(hint.replace(/[^a-z]/g, '').length <= answer.replace(/[^a-z]/g, '').length / 3, `${hint} for ${answer}`)
    nextDoodle(short)
  }
})

test('guess mode: the prize falls from 500 to 100 with each step, and only the strokes so far are sent', () => {
  const t = match(5)
  assert.ok(t.game.view(t.ids[0]).players.every((p) => !p.bot))
  assert.equal(t.game.view(t.ids[0]).mode, 'guess')
  const d = at(t)
  const before = t.ids.map((id) => points(t, id))
  t.ids.forEach((id, step) => {
    assert.deepEqual(t.game.view(id).doodle.strokes.map((s) => s.points), d.strokes.slice(0, d.steps[step]))
    if (step < 4) t.wait(stepOf(t) - 1)
    assert.equal(t.game.view(id).doodle.strokes.length, d.steps[step], 'nothing early')
    t.say(id, { t: 'guess', text: `A ${d.answer}!` })
    assert.equal(points(t, id) - before[step], [500, 400, 300, 200, 100][step])
    t.wait(1)
  })
  assert.ok(t.game.s.show.over, 'everybody has it: no need to wait')
  const { doodle } = t.game.view(t.ids[0])
  assert.equal(doodle.answer, d.answer)
  assert.equal(doodle.strokes.length, d.strokes.length)
  assert.deepEqual(doodle.solved, t.ids)
  assert.equal(doodle.artist, '')
  assert.match(doodle.credit, /Quick, Draw!.*CC BY 4\.0/)
  const { index } = t.game.s.show
  t.wait(TIMES.reveal - 10)
  assert.equal(t.game.s.show.index, index)
  t.wait(10)
  assert.equal(t.game.s.show.index, index + 1)
})

test('a clock that moves on in the middle of an event never lets a whole drawing out', () => {
  const t = match(1)
  let extra = 0
  const { now } = t.game.io
  t.game.io.now = () => now() + extra++ // every look at the clock is a millisecond later
  for (let i = 0; i < 4; i++) {
    const { index } = t.game.s.show
    while (t.game.s.show.index === index) t.game.tick(), t.game.view(t.ids[0])
    assert.equal(t.game.view(t.ids[0]).doodle.strokes.length, at(t).steps[0])
  }
  t.game.io.now = now
})

test('a match gets harder: each doodle is shorter than the one before, and the letters stop', () => {
  const t = match(1)
  const spans = [], letters = []
  for (let i = 0; i < 10; i++) {
    const { startsAt, endsAt } = t.game.s.show
    spans.push(endsAt - startsAt)
    t.wait(5 * stepOf(t) - 1)
    letters.push(t.game.s.show.hints)
    assert.equal(t.game.view(t.ids[0]).doodle.robot, undefined, 'nothing guesses along')
    nextDoodle(t)
  }
  assert.ok(spans.every((x, i) => !i || x < spans[i - 1]), spans.join())
  assert.deepEqual([spans[0], spans[9]], [20000, 14000])
  assert.deepEqual(letters, [2, 2, 2, 2, 1, 1, 1, 0, 0, 0])
})

test('closest guess: up to 80 points for the best try, best first, nothing for nonsense or for people who had it', () => {
  const t = match(5)
  const d = find(t, (d) => d.answer === 'rabbit')
  const [a, b, c, e, f] = t.ids
  const was = Object.fromEntries(t.ids.map((id) => [id, points(t, id)]))
  for (const text of ['wolf', 'hare', 'table']) t.say(a, { t: 'guess', text })
  t.say(b, { t: 'guess', text: 'horse' })
  t.say(c, { t: 'guess', text: 'qwxzvk' })
  t.say(e, { t: 'guess', text: 'hare' })
  t.say(e, { t: 'guess', text: 'bunnies' })
  assert.deepEqual(t.game.s.show.solved, [e], 'another word for the same thing is right')
  assert.equal(t.game.view(a).doodle.closest, undefined, 'not before the end')
  t.wait(5 * stepOf(t))
  const { closest, funniest, answer } = t.game.view(a).doodle
  assert.equal(answer, 'rabbit')
  assert.deepEqual(closest.map((x) => [x.player, x.text]), [[a, 'hare'], [b, 'horse']])
  for (const x of closest) assert.equal(x.points, Math.round(closeness(x.text, 'rabbit') * 0.8))
  assert.equal(points(t, a) - was[a], closest[0].points)
  assert.ok(closest[0].points > closest[1].points && closest[0].points <= 80)
  assert.equal(points(t, c), was[c])
  assert.equal(points(t, f), was[f])
  assert.deepEqual(funniest, { player: a, text: 'table' }, 'the furthest guess that is a real word')
  assert.ok(d)
})

test('guess mode: "so close" is only for the one who typed it; words that give it away are kept back', () => {
  const t = match(2)
  const [a, b] = t.ids
  find(t, (d) => d.answer === 'elephant')
  const got = (id) => t.sent.filter((x) => x.to === id && x.msg.t === 'guess').map((x) => x.msg)
  const start = { a: got(a).length, b: got(b).length }
  t.say(a, { t: 'guess', text: 'elephnt' })
  assert.deepEqual(got(a).at(-1), { t: 'guess', player: a, text: '', right: false, close: true })
  for (const text of ['an elephant with a hat on', 'look e l e p h a n t yes', 'grey fluffy elefant thing here']) t.say(a, { t: 'guess', text })
  assert.equal(got(b).length, start.b, 'the other one hears nothing of these')
  t.say(a, { t: 'guess', text: 'sausage' })
  assert.deepEqual(got(b).at(-1), { t: 'guess', player: a, text: 'sausage', right: false, close: false })
  nextDoodle(t)
  find(t, (d) => d.answer === 'rabbit')
  const count = got(b).length
  t.say(a, { t: 'guess', text: 'some soft bunny jumping around' })
  assert.equal(got(b).length, count, 'other words for it count too')
})

/** No message may hold the answer, or a later stroke before the end. `drawings`: startsAt -> drawing. */
function scanMatch(sent, drawings) {
  let checked = 0
  for (const { msg, at } of sent) {
    if (msg.t === 'guess' && msg.right) assert.equal(msg.text, '')
    if (msg.room?.phase !== 'reveal') continue
    const d = msg.room.doodle
    const real = drawings.get(d.startsAt)
    assert.ok(real)
    const known = ['artist', 'credit', 'strokes', 'startsAt', 'endsAt', 'index', 'of', 'solved', 'hint', 'answer', 'closest', 'funniest']
    assert.deepEqual(Object.keys(d).filter((k) => !known.includes(k)), [])
    if (d.answer) continue
    checked++
    const gone = at - d.startsAt
    assert.equal(d.closest ?? d.funniest, undefined)
    assert.deepEqual(d.strokes.map((s) => s.points), real.strokes.slice(0, real.steps[Math.min(4, Math.floor(gone / stepAt(d.index)))]))
    const texts = []
    JSON.stringify(msg, (k, v) => (typeof v === 'string' && texts.push(v), v))
    for (const x of texts) assert.ok(!new RegExp(`\\b${real.answer}`, 'i').test(x) && closeness(x, real.answer) < 100, `${real.answer} leaked: ${x}`)
  }
  return checked
}

test('whole matches with 1 to 5 people: ten doodles, harder and harder, no bots, no leaks, a fair end', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const n = 1 + (seed % 5)
    const t = friends(n, seed)
    const push = t.sent.push.bind(t.sent)
    t.sent.push = (x) => push({ ...x, at: t.now() })
    t.say(t.ids[0], { t: 'start', mode: 'guess' })
    const seen = []
    const drawings = new Map()
    const heard = [] // [the drawing, what somebody else's phone was told about a guess]
    while (t.game.s.phase === 'reveal') {
      const { show } = t.game.s
      const from = t.sent.length
      if (seen.at(-1) !== at(t)) {
        seen.push(at(t))
        drawings.set(show.startsAt, at(t))
        assert.equal(show.endsAt - show.startsAt, 5 * stepOf(t))
        assert.equal(t.game.view(t.ids[0]).doodle.index, seen.length - 1)
        assert.equal(t.game.view(t.ids[0]).doodle.of, 10)
        for (const id of t.ids)
          for (const text of ['sausage', `is it ${at(t).answer} maybe`, at(t).answer.slice(0, -1) + 'q', at(t).thoughts[0]])
            if (closeness(text, at(t).answer) < 100) t.say(id, { t: 'guess', text })
      }
      const real = at(t)
      if (!show.over) t.ids.forEach((id, i) => show.step >= i && (i + show.index) % 3 && t.say(id, { t: 'guess', text: real.answer }))
      for (const { msg } of t.sent.slice(from)) if (msg.t === 'guess') heard.push([real, msg])
      t.wait(700)
    }
    for (const [real, msg] of heard) assert.ok(!msg.text.toLowerCase().includes(real.answer), `${real.answer} leaked: ${msg.text}`)
    assert.equal(seen.length, 10)
    assert.equal(new Set(seen.map((d) => d.answer)).size, 10, 'ten different things')
    const level = seen.map((d) => ['easy', 'medium', 'hard'].indexOf(d.level))
    assert.deepEqual(level, level.toSorted((a, b) => a - b))
    assert.ok(level[0] === 0 && level[9] === 2)
    assert.ok(scanMatch(t.sent, drawings) >= 10 * n)

    const room = t.game.view(t.ids[0])
    assert.equal(room.phase, 'podium')
    assert.equal(room.phaseEndsAt, t.game.s.endsAt)
    assert.equal(room.players.length, n)
    assert.ok(room.players.every((p) => !p.bot))
    assert.equal(room.doodle, undefined)
    assert.deepEqual(room.results.map((r) => r.points), t.ids.map((id) => points(t, id)).toSorted((a, b) => b - a))
    assert.equal(room.results[0].place, 1)
    assert.ok(room.results.every((r) => r.points > 0 && r.time === null))
    const kinds = room.awards.map((a) => a.kind)
    assert.ok(kinds.includes('eye') && kinds.includes('wildest'), kinds.join())
    assert.ok(room.awards.every((a) => a.text && t.ids.includes(a.player)))
  }
})

test('play again keeps the room; next goes to the lobby; a derby can follow', () => {
  const t = match(2)
  const first = t.game.s.show.startsAt
  t.say(t.ids[0], { t: 'start', mode: 'guess' })
  assert.equal(t.game.s.show.startsAt, first, 'not in the middle')
  t.say(t.ids[1], { t: 'guess', text: at(t).answer })
  while (t.game.s.phase === 'reveal') t.wait(500)
  t.say(t.ids[1], { t: 'start' })
  assert.equal(t.game.s.phase, 'podium', 'only the host')
  t.say(t.ids[0], { t: 'start' })
  assert.equal(t.game.s.phase, 'reveal')
  assert.equal(t.game.s.mode, 'guess')
  assert.ok(t.ids.every((id) => points(t, id) === 0))
  while (t.game.s.phase === 'reveal') t.wait(500)
  t.say(t.ids[0], { t: 'next' })
  assert.equal(t.game.s.phase, 'lobby')
  t.say(t.ids[0], { t: 'start', mode: 'derby' })
  assert.equal(t.game.s.phase, 'riddle')
  assert.equal(t.game.view(t.ids[0]).mode, 'derby')
  assert.equal(t.game.view(t.ids[0]).players.length, 5)

  const idle = match(1)
  while (idle.game.s.phase === 'reveal') idle.wait(500)
  idle.wait(TIMES.podium)
  assert.equal(idle.game.s.phase, 'lobby', 'the end screen does not stay for ever')
})

test('no drawing twice in a room until all are used', () => {
  const t = friends(1)
  const seen = []
  for (let i = 0; i < 61; i++) {
    t.say(t.ids[0], { t: 'start', mode: 'guess' })
    seen.push(t.game.s.show.artist, ...t.game.s.queue)
    t.game.s.queue = []
    while (t.game.s.phase === 'reveal') t.wait(5000)
  }
  assert.equal(new Set(seen.slice(0, 600)).size, 600)
  assert.equal(new Set(seen.slice(600)).size, 10)
})

test('guess mode: joining halfway means playing from the next doodle, and leaving never stops it', () => {
  const t = match(2)
  const [a, b] = t.ids
  t.wait(3000)
  const late = t.join('Late').person
  const me = () => t.game.view(late.id).players.find((p) => p.id === late.id)
  assert.equal(me().ready, false, 'here, but waits for the next one')
  t.say(late.id, { t: 'guess', text: at(t).answer })
  assert.equal(late.points, 0)
  for (const id of [a, b]) t.say(id, { t: 'guess', text: at(t).answer })
  assert.ok(t.game.s.show.over, 'nobody waits for somebody who cannot play yet')
  nextDoodle(t)
  assert.equal(me().ready, true)
  t.say(late.id, { t: 'guess', text: at(t).answer })
  assert.equal(late.points, 500)

  // b drops: the place and the points are kept, but nobody waits.
  const { token, points: had } = t.game.s.people.find((p) => p.id === b)
  t.game.left(b)
  t.settle()
  assert.equal(t.game.view(a).players.find((p) => p.id === b).connected, false)
  t.say(a, { t: 'guess', text: at(t).answer })
  assert.ok(t.game.s.show.over)
  nextDoodle(t)
  assert.equal(t.join('', token).person.id, b)
  t.say(b, { t: 'guess', text: at(t).answer })
  assert.equal(points(t, b), had + 500, 'back in the same doodle')

  // The host leaves for good. The match goes on with a new one, and the place is free after a minute.
  t.game.left(a)
  t.wait(TIMES.away)
  assert.equal(t.game.s.host, b)
  assert.equal(t.game.space(), 2)
  t.wait(TIMES.seat)
  assert.equal(t.game.space(), 3)
  assert.ok(!t.game.view(b).players.some((p) => p.id === a))
  t.game.left(b)
  t.game.left(late.id)
  const { index } = t.game.s.show
  t.wait(30000)
  assert.ok(t.game.s.show.index > index, 'even with nobody there')
  t.wait(TIMES.empty)
  assert.ok(t.game.closed)
})

test('guess mode: who scored and left is still in the results, as long as there are no more than five', () => {
  for (const extra of [0, 4]) {
    const t = match(2)
    const [a, b] = t.ids
    const { token } = t.game.s.people.find((p) => p.id === b)
    t.say(b, { t: 'guess', text: at(t).answer })
    t.game.left(b)
    t.wait(TIMES.seat)
    for (let i = 0; i < extra; i++) t.join('New ' + i)
    while (t.game.s.phase === 'reveal') t.wait(500)
    const { results, players } = t.game.view(a)
    assert.equal(results.length, Math.min(5, 2 + extra))
    assert.equal(players.length, results.length)
    assert.equal(results.some((r) => r.player === b), !extra)
    if (!extra) assert.equal(t.join('', token).person.points, results[0].points)
  }
})

test('guess mode holds five people, and a nap changes nothing', () => {
  const t = match(5)
  assert.equal(t.join('Sixth').error, 'full')
  t.game.left(t.ids[4])
  assert.equal(t.join('Sixth').error, 'full', 'the place is kept for a while')
  t.wait(TIMES.seat)
  assert.ok(t.join('Sixth').person)
  for (let i = 0; i < 60; i++) {
    const before = JSON.stringify(t.game.view(t.ids[1]))
    t.nap()
    assert.equal(JSON.stringify(t.game.view(t.ids[1])), before)
    t.wait(1700)
  }
})

test('derby: ready-made drawings fill the wait after everybody\'s own, up to 4, and stop when all animals are ready', () => {
  const play = (ready) => {
    const t = friends(5)
    t.say(t.ids[0], { t: 'start' })
    t.wait(TIMES.riddle + TIMES.draw - 5000)
    // Three empty papers, so only two doodles of their own.
    for (const i of [0, 1]) t.say(t.ids[i], { t: 'drawn', creatureId: hex(i + 1), answer: words[i], strokes: ink })
    t.wait(5000)
    assert.equal(t.game.s.phase, 'reveal')
    if (ready) for (const id of t.ids) t.say(id, { t: 'ready' })
    const shown = []
    while (t.game.s.phase === 'reveal') {
      const { doodle } = t.game.view(t.ids[0])
      if (doodle && doodle.startsAt !== shown.at(-1)?.startsAt) shown.push(doodle)
      const { show } = t.game.s
      if (show && !show.over && show.artist[0] === '#') {
        const before = points(t, t.ids[4])
        assert.equal(doodle.artist, '')
        assert.ok(doodle.credit && doodle.answer === undefined && doodle.of > doodle.index)
        t.say(t.ids[4], { t: 'guess', text: at(t).answer })
        assert.ok(points(t, t.ids[4]) > before || show.solved.includes(t.ids[4]))
      }
      t.wait(250)
    }
    return shown.map((x) => x.artist)
  }
  const long = play(false)
  assert.equal(long.length, 4)
  assert.ok(long.slice(0, 2).every(Boolean), 'their own first')
  assert.deepEqual(long.slice(2), ['', ''])
  assert.equal(play(true).length, 2, 'everybody is ready, so off they go')
})


// ---------- the derby on real phones ----------
const seatOf = (t, id) => t.game.s.seats.find((x) => x.id === id)

test('every race has its own course number, the same for everybody', () => {
  const t = friends(2)
  const seeds = []
  for (let round = 1; round <= 3; round++) {
    toRace(t)
    const [a, b] = t.ids.map((id) => t.game.view(id).courseSeed)
    assert.ok(Number.isInteger(a) && a >= 0 && a < 1e6)
    assert.equal(a, b)
    seeds.push(a)
    finishAll(t)
  }
  assert.equal(new Set(seeds).size, 3)
})

test('Leave is for good: no waiting, a new host at once, and the others see it', () => {
  const lobby = friends(3)
  lobby.game.left(lobby.ids[0], true)
  lobby.settle()
  assert.deepEqual(lobby.game.view(lobby.ids[1]).players.map((p) => p.id), lobby.ids.slice(1), 'the place in the lobby is free')
  assert.equal(lobby.game.s.host, lobby.ids[1])

  const t = friends(3)
  toRace(t)
  const [host, a, b] = t.ids
  t.wait(TIMES.countdown)
  drive(t, 4)
  t.game.left(host, true)
  t.settle()
  assert.equal(t.game.s.host, a)
  assert.equal(seatOf(t, host).taken, true)
  const row = t.game.view(b).players
  assert.equal(row.find((p) => p.id === host).left, true)
  assert.ok(row.filter((p) => p.id !== host).every((p) => p.left === undefined))
  t.game.left(b)
  t.settle()
  assert.equal(t.game.view(a).players.find((p) => p.id === b).left, undefined, 'a lost line is not a goodbye')

  const drawing = friends(2)
  drawing.say(drawing.ids[0], { t: 'start' })
  drawing.wait(TIMES.riddle)
  drawing.say(drawing.ids[0], { t: 'drawn', creatureId: hex(1), answer: 'zebra', strokes: ink })
  assert.equal(drawing.game.s.phase, 'draw')
  drawing.game.left(drawing.ids[1], true)
  drawing.settle()
  assert.equal(drawing.game.s.phase, 'reveal', 'nobody waits for somebody who left')
})

test('an animal whose line was cut is handed over sooner than a silent one', () => {
  const t = friends(3)
  toRace(t)
  const [, a] = t.ids
  t.wait(TIMES.countdown)
  drive(t, 4)
  t.game.left(a)
  t.settle()
  drive(t, TIMES.cut / 1000 - 0.3)
  assert.equal(seatOf(t, a).taken, false, 'a blip')
  drive(t, 0.8)
  assert.equal(seatOf(t, a).taken, true)
})

test('training that failed: a ready-made animal at once, and nobody waits for the old one', () => {
  const t = friends(2)
  toReveal(t)
  const [a, b] = t.ids
  t.say(b, { t: 'ready' })
  t.say(a, { t: 'drawn', creatureId: '', answer: '', strokes: [] })
  assert.equal(seatOf(t, a).own, false)
  assert.match(seatOf(t, a).creatureId, /^cpu-/)
  assert.equal(seatOf(t, a).answer, 'zebra', 'it is still guessed')
  t.say(b, { t: 'drawn', creatureId: '', answer: '', strokes: [] })
  assert.equal(seatOf(t, b).creatureId, hex(2), 'a trained animal is kept')

  const early = friends(2)
  early.say(early.ids[0], { t: 'start' })
  early.wait(TIMES.riddle)
  early.say(early.ids[0], { t: 'drawn', creatureId: hex(1), answer: 'zebra', strokes: ink })
  early.say(early.ids[0], { t: 'drawn', creatureId: '', answer: '', strokes: [] })
  early.say(early.ids[1], { t: 'drawn', creatureId: hex(2), answer: 'teapot', strokes: ink })
  assert.equal(early.game.s.phase, 'reveal')
  assert.match(seatOf(early, early.ids[0]).creatureId, /^cpu-/)
})

test('everybody gets all the drawings when the race starts, and so does a phone that comes back', () => {
  const t = friends(2)
  toReveal(t)
  const [a, b] = t.ids
  const got = (id) => t.sent.filter((x) => x.to === id && x.msg.t === 'doodles').map((x) => x.msg.strokes)
  t.game.catchUp(a, () => {})
  assert.deepEqual(Object.keys(got(a).at(-1)), [a], 'before the race only your own')
  const before = got(b).length
  for (const id of t.ids) t.say(id, { t: 'ready' })
  while (t.game.s.phase === 'reveal') t.wait(500)
  assert.equal(got(b).length, before + 1)
  assert.deepEqual(Object.keys(got(b).at(-1)).sort(), [a, b].sort())
  assert.deepEqual(got(b).at(-1)[a], ink)
  finishAll(t)
  t.game.catchUp(a, () => {})
  assert.deepEqual(Object.keys(got(a).at(-1)).sort(), [a, b].sort())
})

test('only the host throws for bots', () => {
  const t = friends(2)
  toRace(t)
  const [host, guest] = t.ids
  const bot = t.game.s.seats.find((x) => x.bot).id
  t.wait(TIMES.countdown + 500)
  const tosses = () => t.sent.filter((x) => x.msg.t === 'toss' && x.to === guest).map((x) => [x.msg.from, x.msg.target])
  t.say(host, { t: 'toss', target: guest, player: bot })
  t.say(guest, { t: 'toss', target: host, player: bot })
  t.say(host, { t: 'toss', target: guest, player: guest })
  t.say(guest, { t: 'toss', target: bot })
  assert.deepEqual(tosses(), [[bot, guest], [guest, bot]])
})

test('a riddle belongs to the world the race is in, and does not come twice', async () => {
  const { RIDDLES, GROUND, worldFor } = await import('../../shared/worlds.ts'), { mix } = await import('../../web/src/course/mix.js')
  const { default: cast } = await import('../src/cast.json', { with: { type: 'json' } }), { default: courses } = await import('../../web/public/fixtures/riddles.json', { with: { type: 'json' } })
  for (const c of cast.courses) assert.equal(c.world, worldFor(courses.find((x) => x.id === c.id).track), c.id)
  for (const [world, ground] of Object.entries(GROUND)) assert.deepEqual(new Set(mix(world, 1).sections.map((x) => x[3])), new Set(ground), world)
  for (let n = 0; n < 20; n++) {
    const t = friends(2), seen = [], worlds = []
    for (let round = 0; round < 3; round++) {
      t.game.nextRound()
      const { riddle, courseId } = t.game.s, { world } = cast.courses.find((c) => c.id === courseId)
      assert.ok(RIDDLES[world].includes(riddle), `${riddle} in ${world}`)
      seen.push(riddle); worlds.push(world)
    }
    assert.equal(new Set(seen).size, 3)
    assert.notEqual(worlds[0], worlds[1], 'the second race is somewhere new')
  }
})

test('rude names and guesses are never passed on, and no doodle word is called rude', async () => {
  const { rude } = await import('../src/rude.ts'), { default: library } = await import('../src/doodles.json', { with: { type: 'json' } }), { default: cast } = await import('../src/cast.json', { with: { type: 'json' } })
  const { RIDDLES } = await import('../../shared/worlds.ts'), near = await import('node:fs').then((fs) => fs.readFileSync(new URL('../../shared/near.ts', import.meta.url), 'utf8'))
  const words = [...library.doodles.map((d) => d.answer), ...cast.names, ...cast.bots.map((b) => b.answer), ...Object.values(RIDDLES).flat(),
    ...[...near.matchAll(/'(100 [^']+)'/g)].flatMap((m) => m[1].split(' ').filter((x) => !/^\d+$/.test(x)).map((x) => x.replaceAll('_', ' '))),
    'cockatoo', 'peacock', 'cockerel', 'assassin bug', 'shiitake', 'grape', 'Dick Van Dyke hat', 'blue tit', 'a b c', 'I a m', 'Scunthorpe']
  assert.deepEqual(words.filter(rude), [])
  assert.ok(words.length > 2000, `${words.length} words`)
  for (const bad of ['fuck', 'F.u.c.k', 'sh1t', 'f u c k', 'fuuuck you']) assert.ok(rude(bad), bad)
  const t = friends(2)
  assert.equal(t.join('sh1t').error, 'name')
  const me = t.game.s.people[0]
  const began = performance.now(); rude('.'.repeat(38) + 'aa'); assert.ok(performance.now() - began < 100, 'a line of dots must not hold up the room')
  assert.equal(t.join('fuck', me.token).person.name, me.name, 'coming back with a rude name keeps the old one')
})
