// Gives solo Guess the Doodle every drawing the rooms have. Words only solo had stay. Run after rooms' `npm run doodles`: node web/tools/guess-from-rooms.mjs
import { readFileSync, writeFileSync } from 'node:fs'
const file = new URL('../public/fixtures/guess.json', import.meta.url), old = JSON.parse(readFileSync(file)), { doodles } = JSON.parse(readFileSync(new URL('../../rooms/src/doodles.json', import.meta.url)))
const words = new Set(doodles.map((d) => d.answer)), flat = (s) => s.points ?? s
const all = [...doodles, ...old.doodles.filter((d) => !words.has(d.answer))].map(({ key, answer, level, strokes }) => ({ key, answer, level, strokes: strokes.map(flat) }))
writeFileSync(file, JSON.stringify({ ...old, doodles: all }) + '\n')
console.log(all.length, 'drawings of', new Set(all.map((d) => d.answer)).size, 'things')
