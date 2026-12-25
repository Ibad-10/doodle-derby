// How close a wrong guess is. Run: node tests/near.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { NEAR, closeness, gives, known } from '../shared/near.ts'

const file = (name) => new URL(name, import.meta.url)
const { doodles } = JSON.parse(fs.readFileSync(file('../rooms/src/doodles.json'), 'utf8'))
const answers = [...new Set(doodles.map((d) => d.answer))]
const more = (a, b, answer) => assert.ok(closeness(a, answer) > closeness(b, answer), `${a} (${closeness(a, answer)}) should beat ${b} (${closeness(b, answer)}) for ${answer}`)

// The same word is 100, however it is typed. So is another word for the same thing.
for (const answer of answers) for (const text of [answer, answer.toUpperCase(), ` a ${answer}! `, answer.replace(/s?$/, 's')]) assert.equal(closeness(text, answer), 100, `${text} for ${answer}`)
for (const [text, answer] of [['bunny', 'rabbit'], ['aeroplane', 'airplane'], ['bike', 'bicycle'], ['Trousers', 'pants'], ['a slice of pizza', 'pizza'], ['doughnuts', 'donut'], ['tshirt', 't-shirt']]) assert.equal(closeness(text, answer), 100, text)

// Nothing and nonsense are 0.
for (const answer of answers) for (const text of ['', '   ', '?!', 'a', 'the', 'qwxzvk', 'asdfgh', '12345', '😂', 'constructor']) assert.equal(closeness(text, answer), 0, `${text} for ${answer}`)
assert.equal(closeness('wolf', ''), 0)

// Closer in meaning is worth more.
more('wolf', 'table', 'dog')
more('wolf', 'fish', 'dog')
more('fish', 'table', 'dog')
more('truck', 'boat', 'car')
more('boat', 'banana', 'car')
more('pear', 'pizza', 'apple')
more('pizza', 'hammer', 'apple')
more('moon', 'cloud', 'sun')
more('mitten', 'castle', 'sock')
assert.equal(closeness('table', 'dog'), 0)
assert.ok(closeness('animal', 'dog') > 0)

// Closer in spelling too, and a typo in a related word still counts.
assert.ok(closeness('elefant', 'elephant') >= 60)
assert.ok(closeness('hors', 'horse') >= 60)
more('girafe', 'gira', 'giraffe')
assert.ok(closeness('kiten', 'lion') > 0)
assert.ok(closeness('car', 'cat') < 40, 'short words that look alike are not near')

// Extra words cost a little, and a whole list of words does not pay.
assert.equal(closeness('a big wolf', 'dog'), closeness('wolf', 'dog'))
assert.ok(closeness('grey wolf', 'dog') < closeness('wolf', 'dog'))
assert.ok(closeness('wolf table spoon car house', 'dog') < closeness('wolf', 'dog') / 2)

// Every answer has its own list: 25 or more words, each with a score.
assert.deepEqual(Object.keys(NEAR).sort(), answers.toSorted())
for (const answer of answers) {
  const scores = Object.values(NEAR[answer])
  assert.ok(scores.length >= 25, `${answer} has ${scores.length} words`)
  assert.ok(scores.every((x) => Number.isInteger(x) && x >= 10 && x <= 100), answer)
  assert.ok(new Set(scores).size >= 4, `${answer}: not all the same`)
}
// The other answers must never count as this one.
for (const a of answers) for (const b of answers) if (a !== b) assert.ok(closeness(a, b) < 100, `${a} passes for ${b}`)

for (const text of ['it is a rabbit!', 'some soft bunny jumping around', 'r a b b i t', 'bunny rabbit']) assert.ok(gives(text, 'rabbit'), text)
for (const text of ['wolf', 'a mouse', '', 'qwxzvk']) assert.ok(!gives(text, 'rabbit'), text)
assert.ok(gives('my old alarm clock is broken', 'clock'))
assert.ok(gives('a grey elefant', 'elephant'))

for (const text of ['sausage', 'a table', 'helicopters']) assert.ok(known(text), text)
for (const text of ['', 'qwxzvk', 'lol']) assert.ok(!known(text), text)

// The list would give answers away, so it stays out of the game's own files.
assert.ok(fs.statSync(file('../shared/near.ts')).size < 150 * 1024)
for (const name of fs.readdirSync(file('../web/src'), { recursive: true })) if (/\.[jt]sx?$/.test(name)) assert.ok(!/shared\/near/.test(fs.readFileSync(file('../web/src/' + name.replaceAll('\\', '/')), 'utf8')), name)

console.log(`closeness passes: ${answers.length} answers, ${Object.values(NEAR).reduce((n, x) => n + Object.keys(x).length, 0)} related words`)
