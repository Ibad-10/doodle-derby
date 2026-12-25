// The phone's side (web/src/room.ts) without a server: poses, blending, reconnecting.
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { RoomClient, Track, decodePose, doodleStep, encodePose } from '../../web/src/room.ts'
import { POSE_MAX } from '../../shared/protocol.ts'

test('a pose survives the trip', () => {
  const sent = { index: 3, gear: 2, falls: 7, stamina: 0.5, time: 12.5, qpos: [1.5, -2, 0.25, 1, 0, 0, 0] }
  const data = encodePose(sent)
  assert.equal(data.byteLength, 8 + 4 * 7)
  assert.deepEqual([...new Uint8Array(data).slice(0, 4)], [3, 2, 7, 128])
  assert.equal(new DataView(data).getFloat32(4, true), 12.5)
  const got = decodePose(data)
  assert.deepEqual([...got.qpos], sent.qpos)
  assert.ok(Math.abs(got.stamina - 0.5) < 0.01)
  assert.equal(encodePose({ ...sent, qpos: Array(500).fill(0) }).byteLength, POSE_MAX)
})

const pose = (time, x, rotation = [1, 0, 0, 0]) => decodePose(encodePose({ index: 1, gear: 1, falls: 0, stamina: 1, time, qpos: [x, 0, 1, ...rotation, 0.3] }))

test('others are drawn 120 ms late and blended smoothly, even when poses arrive unevenly', () => {
  const track = new Track()
  assert.equal(track.at(0), undefined)
  let shown = -Infinity
  const arrivals = Array.from({ length: 40 }, (_, i) => ({ time: i / 10, at: 5000 + i * 100 + (i % 3) * 12 }))
  for (let now = 5000; now < 8900; now += 16) {
    while (arrivals.length && arrivals[0].at <= now) {
      const { time, at } = arrivals.shift()
      track.add(pose(time, time * 2), at)
    }
    const p = track.at(now)
    if (now < 5300) continue
    assert.ok(p.qpos[0] >= shown - 0.005, `moved back at ${now}: ${shown} to ${p.qpos[0]}`)
    assert.ok(p.qpos[0] - shown < 0.07 || shown === -Infinity, `jumped at ${now}`) // 16 ms at 2 m/s is 0.032 m
    shown = p.qpos[0]
    assert.ok(Math.abs(p.qpos[0] / 2 - ((now - 5000) / 1000 - 0.12)) < 0.05)
  }
})

test('turning goes the short way round', () => {
  const track = new Track()
  const s = Math.SQRT1_2
  track.add(pose(0, 0, [s, 0, 0, s]), 1000)
  track.add(pose(0.1, 1, [-1, 0, 0, 0]), 1100) // the same as [1, 0, 0, 0]
  const p = track.at(1000 + 120 + 50)
  assert.ok(Math.abs(Math.hypot(...p.qpos.slice(3, 7)) - 1) < 1e-5)
  assert.ok(p.qpos[3] > 0.9 && p.qpos[6] > 0.3, [...p.qpos].join())
})

test('the prize on screen falls with the steps of the room, and is gone once a doodle is over', () => {
  const d = { startsAt: 1000, endsAt: 21000 }
  assert.deepEqual([900, 1000, 4999, 5000, 9000, 13000, 17000, 20999, 25000].map((now) => doodleStep(d, now).prize), [500, 500, 500, 400, 300, 200, 100, 100, 100])
  assert.deepEqual(doodleStep(d, 9500), { step: 2, prize: 300, from: 9000, until: 13000 })
  assert.equal(doodleStep({ ...d, endsAt: 6000, answer: 'cat' }, 6100).prize, 0)
})

test('a line that keeps failing is tried again after growing waits, and what matters is sent later', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000 })
  t.mock.method(Math, 'random', () => 0.5)
  const opened = []
  class Fake {
    readyState = 0
    bufferedAmount = 0
    sent = []
    constructor(url) {
      this.url = url
      opened.push(this)
    }
    send(x) {
      this.sent.push(JSON.parse(x))
    }
    open() {
      this.readyState = 1
      this.onopen()
    }
    get(m) {
      this.onmessage({ data: JSON.stringify(m) })
    }
    close(code = 1006) {
      this.readyState = 3
      this.onclose({ code })
    }
  }
  const real = globalThis.WebSocket
  globalThis.WebSocket = Fake
  try {
    const client = new RoomClient('ABCD', 'Ann', 'https://rooms.test/')
    let told = 0
    client.subscribe(() => told++)
    assert.equal(opened[0].url, 'wss://rooms.test/rooms/ABCD/ws')
    const waits = []
    for (let i = 0; i < 6; i++) {
      const count = opened.length
      opened.at(-1).close()
      let ms = 0
      while (opened.length === count) t.mock.timers.tick(50), (ms += 50)
      waits.push(ms)
    }
    assert.deepEqual(waits, [500, 1000, 2000, 4000, 8000, 8000])
    assert.equal(client.getSnapshot().error, 'offline')

    const room = { code: 'ABCD', host: 'a', round: 1, phase: 'draw', phaseEndsAt: 0, players: [{ id: 'a' }] }
    const welcome = () => ({ t: 'welcome', you: 'a', token: 'secret', now: Date.now() + 5000, room })
    const ws = opened.at(-1)
    ws.open()
    assert.deepEqual(ws.sent, [{ t: 'join', name: 'Ann' }])
    ws.get(welcome())
    const snapshot = client.getSnapshot()
    assert.equal(snapshot.status, 'open')
    assert.equal(snapshot.error, undefined)
    assert.equal(client.getSnapshot(), snapshot, 'the same object until something changes')
    assert.ok(told > 0)
    assert.equal(client.now(), Date.now() + 5000)
    const at = Date.now()
    t.mock.timers.tick(80)
    ws.get({ t: 'pong', at, now: at + 40 + 4900 }) // 80 ms there and back
    assert.equal(client.now(), Date.now() + 4900)

    ws.close()
    assert.equal(client.getSnapshot().status, 'lost')
    client.send({ t: 'drawn', creatureId: 'x', answer: 'zebra', strokes: [] })
    client.send({ t: 'guess', text: 'too late by then' })
    t.mock.timers.tick(500)
    const next = opened.at(-1)
    next.open()
    assert.equal(next.sent[0].token, 'secret')
    assert.equal(next.sent.length, 1)
    next.get(welcome())
    assert.deepEqual(next.sent.slice(1).map((m) => m.t), ['drawn'])

    // Unanswered pings mean a dead line; answered ones, however rare, do not.
    t.mock.timers.tick(9000)
    next.get({ t: 'pong', at: Date.now(), now: Date.now() })
    t.mock.timers.tick(10000)
    assert.equal(client.getSnapshot().status, 'open')
    t.mock.timers.tick(21000)
    assert.equal(client.getSnapshot().status, 'lost')
    t.mock.timers.tick(600)
    assert.notEqual(opened.at(-1), next)
    const last = opened.at(-1)
    last.open()
    last.get(welcome())
    assert.equal(client.getSnapshot().status, 'open')

    const count = opened.length
    last.close(4001)
    t.mock.timers.tick(60000)
    assert.equal(opened.length, count, 'another tab has the place now')
    assert.deepEqual([client.getSnapshot().status, client.getSnapshot().error], ['over', 'moved'])
  } finally {
    globalThis.WebSocket = real
    mock.reset()
  }
})
