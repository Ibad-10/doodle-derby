// The rules around a race: the clock never slows down, places, throws, the end, choosing a course, and picture quality. Run: node tests/heat.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../web/src/sim.js'
import { COURSES, STARTS, road } from '../web/src/course/course.js'
import { AFTER, LIMIT, chooseCourse, makeHeat, worldFor } from '../web/src/course/heat.ts'
import { budget, ladder, REACH, RUNGS } from '../web/src/course/quality.ts'
import { makeRace } from '../web/src/course/race.js'
import { bots } from './bots.mjs'
const mujoco = await loadMujoco()
const field = (r, n = 5) => [...bots, bots[0]].slice(0, n).map((c, i) => new Racer(mujoco, { ...c, race: { ...c.race, road: r, side: STARTS[i] } }))
function run(course, frame, options = {}, n = 5) {
  const r = road(course), racers = field(r, n), heat = makeHeat(racers, r, { seed: 5, ...options }), seen = {}; let real = -3, worst = 0
  while (!heat.result && real < 200) {
    real += frame
    for (const e of heat.step(frame, options.input?.(heat) ?? {})) seen[e.type] = (seen[e.type] ?? 0) + 1
    if (real > 0) worst = Math.max(worst, real - heat.race.time)
  }
  racers.forEach((a) => a.dispose())
  return { heat, seen, real, worst, n }
}
for (const [id, frame] of [['desert', 1 / 60], ['desert', 0.125], ['mountain', 1 / 60]]) {
  const { heat, seen, real, worst, n } = run(COURSES[id], frame), f = heat.result
  assert(worst < frame / 100 + 0.006, `the clock slipped ${worst.toFixed(3)} s at ${(1 / frame).toFixed(0)} pictures a second`)
  assert(f && !f.dnf && Math.abs(real - f.time - AFTER) < frame + 0.02, 'the result comes a moment after the line')
  assert.deepEqual([...f.order].sort(), Array.from({ length: n }, (_, i) => i))
  assert.equal(f.order[f.place - 1], 0)
  assert(Math.abs(f.splits.reduce((sum, x) => sum + x.seconds, 0) - f.time) < 0.02, 'splits add up')
  assert.deepEqual(f.splits.map((x) => x.world), id === 'desert' ? ['sand', 'mud', 'sand'] : ['snow', 'ice', 'snow'])
  assert(seen.land > 0 && seen.toss > 0 && seen.snow > 0, JSON.stringify(seen))
  console.log('ok', id, `${(1 / frame).toFixed(0)} a second: ${f.time.toFixed(1)} s, place ${f.place},`, JSON.stringify(seen))
}
{ // the same race twice is the same race
  const a = run(COURSES.desert, 1 / 60).heat.result, b = run(COURSES.desert, 1 / 60).heat.result
  assert.deepEqual(a, b); console.log('ok the same seed gives the same race')
}
{ // one racer alone, and somebody who never arrives
  const solo = run(COURSES.desert, 1 / 30, {}, 1).heat.result
  assert.deepEqual([solo.place, solo.order], [1, [0]])
  const { heat } = run(COURSES.desert, 1 / 30, { limit: 12 }, 3)
  assert(heat.result.dnf && heat.result.place === 3 && heat.result.order.at(-1) === 0 && heat.result.splits.length === 1 && LIMIT === 120)
  console.log('ok alone, and out of time')
}
{ // throws: only at somebody just ahead, three until the ground changes
  const r = road(COURSES.desert), racers = field(r, 2), heat = makeHeat(racers, r, { seed: 5, bots: [undefined, 0.8] })
  assert.equal(heat.toss(0), false, 'nothing to throw at on the line')
  heat.step(3.1); racers[1].stand(6, 0); racers[1].markX = 6; heat.step(0.02)
  assert.equal(heat.toss(0), true); assert.equal(heat.toss(0), false, 'one ball in the air'); assert.equal(heat.ammo[0], 2)
  let hit; for (let i = 0; i < 60 && !hit; i++) hit = heat.step(1 / 60).find((e) => e.type === 'snow')
  assert.deepEqual([hit.i, hit.by], [1, 0]); assert(racers[1].dazed > 0)
  racers.forEach((a) => a.dispose()); console.log('ok throws')
}
{ // an animal saved before mud existed knows no drag for it; and a blow-up in the physics must not send anybody back to the start
  const old = JSON.parse(readFileSync(new URL('../web/public/fixtures/workshop.json', import.meta.url))).creature, r = road({ ...COURSES.desert, obstacles: [] })
  assert.equal(old.race.meta.drag.mud, undefined)
  const a = new Racer(mujoco, { ...old, race: { ...old.race, road: r } })
  let back = 0
  for (let i = 0; i < 60 * 90 && a.finishedAt === null; i++) { const was = a.s; a.update(1 / 60, { throttle: 1 }); back = Math.max(back, was - a.s) }
  assert(a.finishedAt !== null && back < 0.5, `slipped back ${back.toFixed(1)} m, at ${a.s.toFixed(0)} m`)
  a.reset(); while (a.s < 20) a.update(1 / 60, { throttle: 1 })
  a.data.qvel[0] = NaN; a.update(1 / 60, { throttle: 1 }); assert(Math.abs(a.s - 20) < 1, `woke up at ${a.s.toFixed(1)} m`)
  a.dispose(); console.log('ok old animals')
}
{ // courses
  const q = (s) => new URLSearchParams(s)
  assert.deepEqual(chooseCourse(q('course=mountain&seed=7'), 'desert'), chooseCourse(q('course=mountain&seed=7'), 'desert', () => 0.3))
  assert.equal(chooseCourse(q('course=mountain&seed=7'), 'desert').id, 'mountain')
  assert.equal(chooseCourse(q('seed=7'), 'desert').id, 'desert')
  assert.equal(chooseCourse(q('course=nonsense&seed=-4x'), 'desert', () => 0.5).id, 'desert')
  assert.notDeepEqual(chooseCourse(q(''), 'desert', () => 0.1), chooseCourse(q(''), 'desert', () => 0.9))
  assert.equal(chooseCourse(q('course=mountain'), 'desert', undefined, true), COURSES.mountain)
  for (const id of ['jungle', 'candy']) {
    assert.equal(chooseCourse(q(`course=${id}&seed=7`), 'desert').id, id)
    assert.equal(chooseCourse(q('course=constructor'), id, undefined, true), COURSES[id])
  }
  assert.deepEqual([[['sand', 14], ['ice', 12]], [['snow', 9], ['sand', 9], ['ice', 9]], [['grass', 14], ['mud', 14]]].map(worldFor), ['desert', 'mountain', 'desert'])
  console.log('ok courses')
}
{ // on a slow phone, computer racers far from the player run on without physics: same sort of race, much less work
  const race = (reach) => {
    const r = road(COURSES.mountain), racers = field(r), race = makeRace(racers, r, { seed: 5, bots: [0.8, 0.9, 0.7, 0.8, 0.6] }); let off = 0, jump = 0, spent = 0, clock = 0
    race.reach = reach
    while (clock < 100 && racers.some((a) => a.finishedAt === null)) {
      const was = racers.map((a) => a.s), t = performance.now(); race.step(clock += 1 / 60); spent += performance.now() - t
      racers.forEach((a, i) => { off = Math.max(off, Math.abs(a.side)); jump = Math.max(jump, Math.abs(a.s - was[i])) })
    }
    const times = racers.map((a) => a.finishedAt); racers.forEach((a) => a.dispose()); return { times, off, jump, spent }
  }
  const all = race(Infinity), some = race(6), none = race(0)
  for (const x of [some, none]) {
    assert(x.off <= 5 && x.jump < 0.35, `off ${x.off}, jumped ${x.jump}`)
    x.times.forEach((t, i) => assert(t && Math.abs(t / all.times[i] - 1) < 0.35, `racer ${i}: ${t} instead of ${all.times[i]}`))
  }
  assert(none.spent < all.spent * 0.6, `${none.spent} of ${all.spent} ms`)
  console.log('ok far racers', [all, some, none].map((x) => `${x.times.map((t) => t.toFixed(0)).join(' ')} s in ${x.spent.toFixed(0)} ms`).join(' | '))
  const go = (cost) => { const next = budget(); let reach = Infinity; for (let i = 0; i < 1200; i++) reach = next(cost(reach), 16.7); return reach }
  assert.equal(go(() => 3), Infinity); assert.equal(go((reach) => (reach === Infinity ? 12 : reach > 8 ? 10 : 5)), 8); assert.equal(go(() => 15), 0)
  assert.equal(budget(0.6)(0, 0), REACH[1]); assert.equal(budget(0.1)(0, 0), Infinity)
}
{ // picture quality: a hiccup is ignored, slow frames step down, a phone that is capped at 30 is left in the middle
  const go = (cost, start = 0, n = 2400) => { const next = ladder(start); let rung = start; for (let i = 0; i < n; i++) rung = next(cost(rung, i)); return rung }
  assert.equal(go((_, i) => (i === 300 ? 400 : 16.7)), 0)
  assert.equal(go((rung) => [40, 34, 25, 17, 14][rung]), 3)
  assert.equal(go(() => 33.3), 2)
  assert.equal(go(() => 80), 4, 'a phone that is just slow stays on the lightest picture')
  assert.equal(go(() => 16.7, 3), 0, 'a fast phone climbs back')
  const seen = []; assert.equal(go((rung) => (seen.push(rung), [40, 30, 16, 16, 16][rung]), 3, 6000), 2, 'a step that proved too heavy is not tried again')
  assert(seen.filter((rung, i) => i && rung !== seen[i - 1]).length === 3, 'no to and fro')
  assert(RUNGS.every((x, i) => !i || x.level <= RUNGS[i - 1].level)); console.log('ok quality')
}
