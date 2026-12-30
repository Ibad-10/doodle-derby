// Pure matching and scoring for Guess the Doodle. Run: node tests/guess.mjs
import assert from 'node:assert/strict'
import { judge, levelOf, guessPoints, pace, hintTimes } from '../shared/guess.ts'

// Exact answers still work through case, accents, punctuation, articles and plurals.
assert.equal(judge('cat', 'cat'), 'right')
assert.equal(judge('  CATS! ', 'cat'), 'right')
assert.equal(judge('The Cat', 'cat'), 'right')
assert.equal(judge('a butterfly', 'butterflies'), 'right')
assert.equal(judge('cafe', 'café'), 'right')
assert.equal(judge('ice cream', 'ice-cream'), 'right')
assert.equal(judge('fire truck', 'firetruck'), 'right')

// A short synonym list is accepted as correct.
assert.equal(judge('bunny', 'rabbit'), 'right')
assert.equal(judge('aeroplane', 'airplane'), 'right')
assert.equal(judge('bike', 'bicycle'), 'right')
assert.equal(judge('couch', 'sofa'), 'right')

// Small typos in longer words are close, so the player knows to try again.
assert.equal(judge('hors', 'horse'), 'close')
assert.equal(judge('elephante', 'elephant'), 'close')
assert.equal(judge('hot air baloon', 'hot air balloon'), 'close')
assert.equal(judge('ice', 'ice cream'), 'close')

// Short words and different meanings must not collapse into each other.
assert.equal(judge('cat', 'car'), 'wrong')
assert.equal(judge('car', 'cat'), 'wrong')
assert.equal(judge('bat', 'cat'), 'wrong')
assert.equal(judge('dog', 'horse'), 'wrong')
assert.equal(judge('', 'horse'), 'wrong')

// Names in any alphabet can be guessed; an emoji has no letters, so nothing matches it.
assert.equal(judge('Кошка!', 'кошка'), 'right')
assert.equal(judge('γάτα', 'γατα'), 'right')
assert.equal(judge('猫', '猫'), 'right')
assert.equal(judge('बिल्ली', 'बिल्ली'), 'right')
assert.equal(judge('собака', 'кошка'), 'wrong')
assert.equal(judge('🐱', '🐱'), 'wrong')
// Some emoji carry an invisible mark, which must not count as a word.
assert.equal(judge('cat', 'cat \u2764\ufe0f'), 'right')
assert.equal(judge('cat\u2764\ufe0f', 'cat'), 'right')
assert.equal(judge('\u2764\ufe0f', '\u2600\ufe0f'), 'wrong')

assert.equal(levelOf(1), 'easy')
assert.equal(levelOf(0.75), 'easy')
assert.equal(levelOf(0.749), 'medium')
assert.equal(levelOf(0.4), 'medium')
assert.equal(levelOf(0.399), 'hard')
assert.equal(levelOf(0), 'hard')

// Half of each prize is fixed and half depends on the time left.
assert.equal(guessPoints('easy', 10, 10), 50)
assert.equal(guessPoints('medium', 10, 10), 100)
assert.equal(guessPoints('hard', 10, 10), 150)
assert.equal(guessPoints('easy', 0, 10), 25)
assert.equal(guessPoints('medium', 0, 10), 50)
assert.equal(guessPoints('hard', 0, 10), 75)
assert.equal(guessPoints('easy', 5, 10), 38)
assert.equal(guessPoints('medium', 5, 10), 75)
assert.equal(guessPoints('hard', 5, 10), 113)
assert.equal(guessPoints('hard', 99, 10), 150)
assert.equal(guessPoints('hard', -4, 10), 75)

assert.equal(pace(0), 1)
assert.equal(pace(9), 0.7)
assert.equal(pace(20), 0.7)
assert.deepEqual([0, 4, 7].map((i) => hintTimes(i).length), [2, 1, 0])

console.log('guess matching and scoring pass')
