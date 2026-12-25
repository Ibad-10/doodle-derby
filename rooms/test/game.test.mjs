// The rules of a room on a fake clock. No network, no waiting.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Game, TIMES, fresh } from '../src/game.ts'
import cast from '../src/cast.json' with { type: 'json' }
import { encodePose } from '../../web/src/room.ts'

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
    t.say(a, { t: 'vote', player: a })
    assert.deepEqual(t.game.s.votes, {}, 'not for yourself')
    t.say(a, { t: 'vote', player: b })
    t.say(b, { t: 'vote', player: a })
    t.say(c, { t: 'vote', player: a })
    assert.equal(t.game.s.people.find((p) => p.id === a).points, before + 100)
    assert.ok(t.game.view(a).awards.some((x) => x.kind === 'votes' && x.player === a))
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
