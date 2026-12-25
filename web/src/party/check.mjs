import assert from 'node:assert/strict'
import { strokes } from './strokes.ts'
import { runnerImport } from 'vite'

const { module: { fake, advance, send } } = await runnerImport('./src/party/fake.ts', { envDir: false })

const pen = { kind: 'pen', color: '#abcdef', size: 8, mirror: true, points: [[-2, 91.7], [500, 550]] }
const pair = strokes([pen, { kind: 'clear' }, pen])
assert.deepEqual(pair.map(s => s.points), [[0, 92, 500, 512], [512, 92, 12, 512]])
const long = { ...pen, points: Array.from({ length: 5000 }, (_, i) => [i % 512, i % 7]) }
const packet = strokes(Array(12).fill(long))
assert.equal(packet.length, 24)
assert.deepEqual(packet[0].points.slice(-2), [391, 1])
assert.ok(Buffer.byteLength(JSON.stringify(packet)) <= 30000)
assert.ok(Buffer.byteLength(JSON.stringify(strokes(Array(900).fill(pen)))) <= 30000)
console.log('Strokes: clear, mirror, bounds, endpoints and 30 KB cap passed')

let s = fake('guest', 'Yak')
assert.equal(send(s, { t: 'start' }).room.phase, 'lobby')
s = fake('lobby', 'Yak')
assert.equal(s.room.players.length, 5)
for (let round = 1; round <= 3; round++) {
  s = send(s, { t: round === 1 ? 'start' : 'next' })
  assert.equal(s.room.phase, 'riddle')
  assert.equal(s.room.round, round)
  s = advance(s)
  assert.equal(s.room.phase, 'draw')
  s = send(s, { t: 'drawn', answer: 'yak', creatureId: 'demo', strokes: pair })
  assert.ok(s.room.players.find(p => p.id === s.you).drawn)
  s = advance(s)
  assert.equal(s.room.phase, 'reveal')
  assert.equal(s.room.doodle.answer, undefined)
  s = advance(s)
  assert.ok(s.room.doodle.answer)
  s = advance(s)
  assert.equal(s.room.phase, 'race')
  s = advance(s)
  assert.equal(s.room.results.length, 5)
  const other = s.room.players.find(p => !p.bot && p.id !== s.you)
  assert.equal(send(s, { t: 'vote', player: s.you }).vote, undefined)
  s = send(s, { t: 'vote', player: other.id })
  assert.equal(s.vote, other.id)
  assert.deepEqual(send(s, { t: 'vote', player: other.id }), s)
}
assert.equal(send(s, { t: 'next' }).room.phase, 'champion')
console.log('Rooms: host, three rounds, hidden answer, results, votes and champion passed')

const spectator = fake('late', 'Yak')
assert.ok(spectator.watching)
const watched = advance(fake('race', 'Yak'))
const seated = advance({ ...watched, watching: true, you: '2' })
assert.equal(seated.you, '2')
assert.ok(!seated.watching)
for (let n = 1; n <= 5; n++) {
  const { room } = fake('podium', 'Yak', n)
  assert.equal(room.players.filter(p => !p.bot).length, n)
  assert.equal(room.results.length, n)
}
console.log('Spectator seat and one to five human finishers passed')
