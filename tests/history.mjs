// Two devices racing the same creature. Run: node tests/history.mjs
import assert from 'node:assert/strict'
import { KEPT, mergeResults } from '../web/src/history.ts'

const race = (at, track = 'lake') => ({ track, time: 20, place: 1, at })
// Each device raced once since they last agreed; the shared race is not doubled.
assert.deepEqual(mergeResults([race(1), race(3)], [race(1), race(2)]), [race(1), race(2), race(3)])
assert.deepEqual(mergeResults([], [race(1)]), [race(1)])
// Only the newest races are kept.
const many = Array.from({ length: KEPT }, (_, i) => race(i + 1))
assert.deepEqual(mergeResults(many, [race(99)]), [...many.slice(1), race(99)])
console.log('merging race history passes')
