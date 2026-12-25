import assert from 'node:assert/strict'
import test from 'node:test'
import session from '../../web/public/fixtures/workshop.json' with { type: 'json' }
import * as replay from './replay.mjs'

test('the bound pitches nose down, then the trot carries the runner forward', () => {
  assert.equal(typeof replay.camp, 'function')
  const frame = replay.camp(session)
  const dive = frame(3.5, 10)
  assert.ok(dive.q[5] > .45 && dive.q[0] < -.4)
  assert.ok(frame(8, 10).q[0] > 4)
  assert.deepEqual(frame(8, 10).q, frame(8, 90).q)
})

test('any drill can yield to the winning sand walk, then hold at the line', () => {
  const frame = replay.camp(session)
  for (const wait of [10, 14.6, 25, 47.25, 90]) {
    assert.equal(frame(wait - .01, wait).leaving, false)
    assert.deepEqual(frame(wait + 1, wait).q, session.events.find(e => e.i === 29).data.frames[15])
    assert.ok(frame(wait + 3, wait).arrived)
    assert.deepEqual(frame(wait + 3, wait).q, frame(wait + 9, wait).q)
  }
})

test('reduced motion holds stills instead of moving the belt or walking out', () => {
  const frame = replay.camp(session)
  assert.deepEqual(frame(2.1, 10, true), frame(4.7, 10, true))
  assert.ok(frame(10, 10, true).arrived)
})
