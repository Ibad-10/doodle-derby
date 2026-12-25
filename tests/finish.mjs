// The photo finish: the tape, the slow motion, the rules in a room, and that the race itself never notices. Then real browsers play it.
// Run: node tests/finish.mjs [--fast: without browsers] [folder for pictures]
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import loadMujoco from '../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../web/src/sim.js'
import { COURSES, STARTS, road } from '../web/src/course/course.js'
import { makeFeel } from '../web/src/course/feel.ts'
import { AFTER, makeHeat } from '../web/src/course/heat.ts'
import { before, makeFilm, makeTape, PHOTO, ROLL, SPAN, STILL } from '../web/src/course/finish.ts'
import { bots } from './bots.mjs'

const args = process.argv.slice(2), out = args.find((x) => !x.startsWith('--')), near = (a, b, by, why) => assert(Math.abs(a - b) <= by, `${why}: ${a} instead of ${b}`)
{ // slow motion: all three seconds, always slower than life, slowest at the line, five seconds at most with the photo
  assert.equal(SPAN, 3); assert.equal(before(0), 3); near(before(ROLL), 0, 1e-9, 'the film ends on the line'); near(before(ROLL + 9), 0, 1e-9, 'and stays there')
  assert(ROLL + PHOTO <= 5 && STILL === 1.5)
  let was = 1
  for (let t = 0.05; t < ROLL; t += 0.05) { const speed = (before(t - 0.05) - before(t)) / 0.05; assert(speed > 0 && speed < 0.95 && speed <= was + 1e-6, `${speed} at ${t}`); was = speed }
  assert(was < 0.4); console.log(`ok slow motion: ${ROLL.toFixed(2)} s of film and ${PHOTO} s of photo`)
}
/** Animals that run in a straight line at 2 m a second. */
const dolls = (n, bodies = 18) => Array.from({ length: n }, (_, i) => ({
  time: 0, s: 0, side: i, phase: 0, throttle: 1, downFor: 0, dazed: 0, painted: 0, meta: { bodies },
  data: { xpos: new Float64Array(3 * bodies), xquat: new Float64Array(4 * bodies).map((_, k) => (k % 4 ? 0 : 1)) },
}))
function at(list, t) { for (const [i, r] of list.entries()) { r.time = t; r.s = 2 * t + i; r.phase = (9 * t) % (2 * Math.PI); for (let b = 1; b < r.meta.bodies; b++) r.data.xpos.set([2 * t + i, b, i], 3 * b) } }
{ // the tape goes round and keeps the newest seconds
  for (const n of [1, 5]) for (const rate of [30, 60, 144]) {
    const list = dolls(n), tape = makeTape(list, () => 0.1)
    assert(tape.bytes <= 2 ** 20, `${tape.bytes} bytes`)
    for (let k = 1; k <= 40 * rate; k++) { at(list, k / rate); tape.record(k / rate) }
    for (let i = 0; i < n; i++) {
      assert(40 - tape.from(i) >= SPAN + 0.5, `keeps ${40 - tape.from(i)} s at ${rate} a second`)
      for (const t of [37, 37.5004, 38.123, 39.99]) {
        const { s, xpos, xquat, phase, stretch, side } = tape.seek(i, t)
        near(s, 2 * t + i, 2e-3, 'metres'); near(xpos[3 * 17], 2 * t + i, 2e-3, 'last body'); assert.deepEqual([xpos[3 * 17 + 1], side], [17, i]); near(stretch, 0.1, 1e-6, 'stretch')
        near(xquat[4], 1, 1e-6, 'turn'); near(Math.cos(phase - 9 * t), 1, 1e-3, 'the step it is in, also where the count starts again')
      }
      near(tape.seek(i, 99).s, 80 + i, 0.03, 'after the end it stands still')
      near(tape.seek(i, 0).s, 2 * tape.from(i) + i, 1e-3, 'before the start too')
    }
  }
  const many = dolls(5, 60), tape = makeTape(many, () => 0); assert(tape.bytes <= 2 ** 20, 'huge animals get fewer pictures, not more memory')
  for (let k = 1; k <= 3000; k++) { at(many, k / 60); tape.record(k / 60) }
  assert(50 - tape.from(0) >= SPAN); near(tape.seek(0, 48.03).s, 96.06, 2e-3, 'huge animals')
  console.log('ok tape goes round,', makeTape(dolls(5), () => 0).bytes, 'bytes for the five biggest animals')
}
{ // turning the short way round, and no glide over a jump
  const [r] = dolls(1, 2), tape = makeTape([r], () => 0)
  r.time = 1; r.data.xquat.set([1, 0, 0, 0], 4); tape.record(1)
  r.time = 1.1; r.data.xquat.set([-Math.cos(0.1), 0, 0, -Math.sin(0.1)], 4); tape.record(1.1)
  const [w, , , z] = tape.seek(0, 1.05).xquat.subarray(4); near(Math.abs(Math.atan2(z, w)), 0.05, 1e-3, 'half the turn')
  r.time = 1.2; r.data.xpos.set([9, 0, 0], 3); tape.record(1.2); assert([0, 9].includes(tape.seek(0, 1.15).xpos[3]), 'here or there')
  console.log('ok turns and jumps')
}
const mujoco = await loadMujoco()
/** A whole race at 60 pictures a second. each: after every picture, with the film clock in ms. */
function race({ n = 5, from = 0, course = COURSES.desert, each, options = {}, still = false, until = (heat) => heat.result }) {
  const r = road(course), racers = [...bots, bots[0]].slice(0, n).map((c, i) => new Racer(mujoco, { ...c, race: { ...c.race, road: r, side: STARTS[i] } }))
  const heat = makeHeat(racers, r, { seed: 5, ...options }), feel = makeFeel(heat, still), film = makeFilm(heat, feel, still)
  if (from) racers.forEach((a, i) => { a.stand(r.length - from, STARTS[i]); a.markX = a.s })
  for (let k = 0; k < 60 * 200 && !until(heat); k++) { feel.step(1 / 60, heat.step(1 / 60)); film.record(); each?.(film, heat, (k * 1000) / 60) }
  return { heat, film, racers, road: r, free: () => racers.forEach((a) => a.dispose()) }
}
const roll = (film, seen = [], began = 1000) => { for (let ms = began; ms < began + 9000; ms += 1000 / 60) { const now = film.roll(ms); if (!now) return { seconds: (ms - began) / 1000, seen }; seen.push({ now, time: film.time, s: film.cast.map((a) => a.s) }) } }
{ // five racers: the last three seconds, then the animal is on the line
  const { heat, film, racers, road: r, free } = race({}), me = racers[0]
  assert(film.bytes <= 2 ** 20); assert.equal(film.roll(1), undefined, 'nothing before the start'); assert.equal(film.start(1000), true)
  const { seconds, seen } = roll(film), photo = seen.filter((x) => x.now === 'photo')
  assert(seconds <= 5 && seconds > 4.5, `${seconds} s`); near(seen[0].time, me.finishedAt - SPAN, 0.03, 'from three seconds before'); near(photo.length / 60, PHOTO, 0.05, 'the photo')
  assert(photo.every((x) => x.time === me.finishedAt)); near(photo[0].s[0], r.length, 0.08, 'on the line'); assert(seen.every((x, k) => !k || x.time >= seen[k - 1].time))
  const ahead = racers.filter((a, i) => i && a.finishedAt !== null && a.finishedAt < me.finishedAt).length
  assert.equal(photo[0].s.filter((s, i) => i && s > photo[0].s[0]).length, ahead, 'the photo shows the same place as the result'); assert.equal(heat.result.place, ahead + 1)
  assert.equal(film.start(9999), false, 'once a race'); free(); console.log('ok five racers,', film.bytes, 'bytes, place', ahead + 1)
}
{ // a race of less than three seconds shows what there is
  const { film, free } = race({ n: 2, from: 3.5 }); assert(film.start(1000))
  const { seconds, seen } = roll(film); assert(seconds < 4.9 && seconds > PHOTO + 0.5, `${seconds} s`); assert(seen[0].time >= 0 && seen[0].time < 0.1, `from ${seen[0].time}`); assert(seen.at(-1).now === 'photo'); free()
  console.log(`ok short race: ${seconds.toFixed(1)} s of film`)
}
{ // somebody who never arrives: as a rival fine, as the player no film
  const stuck = (i) => (_, heat) => { const a = heat.racers[i]; if (a.s > 60) a.stand(20, 0) }
  const a = race({ n: 3, each: stuck(2) }); assert.equal(a.racers[2].finishedAt, null); assert(a.film.start(0)); assert(roll(a.film, [], 0).seen.at(-1).s[2] < 61); a.free()
  const b = race({ n: 3, each: stuck(0), options: { limit: 50 } }); assert(b.heat.result.dnf); assert.equal(b.film.start(0), false); assert.equal(b.film.roll(1), undefined); b.free()
  console.log('ok one that never finishes')
}
{ // reduced motion: only the photo. A skip stops at once.
  const { film, racers, free } = race({ n: 2, from: 12, still: true }); assert(film.start(1000))
  const { seconds, seen } = roll(film); near(seconds, STILL, 0.03, 'photo'); assert(seen.every((x) => x.now === 'photo' && x.time === racers[0].finishedAt)); free()
  const b = race({ n: 2, from: 12 }); b.film.start(1000); assert.equal(b.film.roll(1500), 'play'); b.film.stop(); assert.equal(b.film.on, false); assert.equal(b.film.roll(1516), undefined); b.free(); console.log('ok reduced motion and skip')
}
{ // In a room the race goes on underneath. Showing the film must not change one number of it, nor what the other phones hear.
  const net = { drives: () => true, pose: () => undefined, latest: () => undefined, quiet: () => 0 }, hold = (heat) => heat.clock > 1 && heat.racers.every((a) => a.finishedAt !== null)
  const run = (show) => {
    const told = [], shown = []
    const x = race({ options: { net, bots: [0.95, 0.5, 0.6, 0.5, 0.4] }, until: hold, each(film, heat, ms) {
      if (heat.clock > 0.2 && heat.clock < 90) heat.racers[4].s > 55 && heat.racers[0].finishedAt === null && heat.racers[4].stand(40, -3.6) // the last one is far behind
      if (show) {
        film.fill(ms)
        const now = film.roll(ms)
        if (now) {
          const far = Math.max(...heat.racers.filter((a) => a.finishedAt === null).map((a) => heat.road.length - a.s)); shown.push({ now, far, since: heat.clock - heat.racers[0].finishedAt, ms })
          heat.racers.forEach((a, i) => film.wear(i, () => { assert(Math.abs(a.data.xpos[3] - film.cast[i].xpos[3]) < 1e-9 && a.phase === film.cast[i].phase); a.data.xpos[5] -= 3 }))
        }
      }
      const { qpos, time, falls } = heat.race.out(0); told.push([time, falls, ...qpos])
    } })
    const end = x.racers.map((a) => [a.finishedAt, a.s, a.phase, a.k, ...a.data.qpos, ...a.data.xpos, ...a.data.xquat, ...a.data.qvel]); x.free(); return { told, end, shown }
  }
  const plain = run(false), filmed = run(true), { shown } = filmed
  assert.deepEqual(filmed.end, plain.end); assert.deepEqual(filmed.told, plain.told)
  assert(shown.length > 200 && shown.at(-1).now === 'photo', `${shown.length} pictures`); near(shown[0].since, AFTER, 0.05, 'after the cheering'); assert(shown[0].far > 15); assert((shown.at(-1).ms - shown[0].ms) / 1000 < 5)
  console.log(`ok in a room: ${told(filmed)} poses are the same with and without the film`)
  function told(x) { return x.told.length }
}
{ // It makes way before the last one arrives, does not begin when the wait is short, and puts everything back when drawing fails.
  const { film, heat, racers, road: r, free } = race({ n: 2, from: 12 }), [me, last] = racers, set = (metres) => { last.finishedAt = null; last.stand(r.length - metres, 0) }
  set(9); film.fill(0); assert.equal(film.on, false, 'too short a wait')
  set(30); film.fill(0); assert.equal(film.on, true); assert.equal(film.roll(100), 'play'); set(3); film.fill(200); assert.equal(film.on, true)
  const was = [me.phase, me.k, ...me.data.xpos, ...me.data.xquat]; assert.throws(() => film.wear(0, () => { throw Error('paint') })); assert.deepEqual([me.phase, me.k, ...me.data.xpos, ...me.data.xquat], was)
  set(1.5); film.fill(300); assert.equal(film.on, false, 'makes way'); set(30); film.fill(400); assert.equal(film.on, false, 'once'); free()
  const b = race({ n: 2, from: 12 }); b.racers[1].finishedAt = null; b.racers[1].stand(20, 0); b.racers[0].remote = true; b.film.fill(0); assert.equal(b.film.on, false, 'somebody else brought my animal home'); b.free()
  const c = race({ n: 2, from: 12 }), blank = makeFilm(c.heat, makeFeel(c.heat, false), false); assert.equal(blank.start(0), false, 'no tape, no film'); c.free()
  assert(heat); console.log('ok makes way in a room')
}
if (args.includes('--fast')) process.exit()

// ---------- browsers ----------
const web = fileURLToPath(new URL('../web/', import.meta.url)), { chromium } = createRequire(web + 'package.json')('playwright'), { createServer } = await import(new URL('../web/node_modules/vite/dist/node/index.js', import.meta.url))
if (out) mkdirSync(out, { recursive: true })
const server = await createServer({ root: web, envDir: false, cacheDir: web + 'node_modules/.vite-race', logLevel: 'error', server: { hmr: false, host: '127.0.0.1' }, define: { 'import.meta.env.VITE_API_URL': '""' } })
let browser
/** One race that starts just before the line. end: what the player does with the film. */
async function play(width, height, end, { query = 'course=desert', reduce = false, quiet = false, behind = 9, ahead = 0, bare = false, name } = {}) {
  const phone = width !== 1280, context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone, reducedMotion: reduce ? 'reduce' : 'no-preference' })
  const p = await context.newPage(), errors = [], shot = async (n) => { if (out && name) await p.screenshot({ path: `${out}/${name}-${width}-${n}.jpg`, type: 'jpeg', quality: 84 }) }
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !(bare && /ERR_FAILED/.test(m.text()))) errors.push(m.text().slice(0, 300)) })
  if (bare) await p.route(/doodle-skin\.js|fixtures\/skins/, (r) => r.abort()) // no clay and no drawing: plain balls and tubes
  await p.addInitScript(() => {
    window.played = []; const real = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.played.push(this.src); return real.call(this) }
    window.log = []
    requestAnimationFrame(function look(now) {
      const e = document.querySelector('.finish-film'), what = e ? e.dataset.now : document.querySelector('[data-result]') ? 'result' : 'race'
      if (window.log.at(-1)?.what !== what) window.log.push({ what, now, text: e?.innerText, clicks: window.played.filter((x) => /click_001/.test(x)).length })
      requestAnimationFrame(look)
    })
  })
  await p.goto(`${server.resolvedUrls.local[0]}race.html?${query}&stats`)
  if (quiet) await p.getByRole('button', { name: 'Mute' }).click()
  await p.getByRole('button', { name: 'Start race' }).click({ timeout: 90000 })
  await p.waitForFunction(() => window.heat?.clock > 0.3, undefined, { timeout: 60000 })
  if (!phone && behind) await p.keyboard.down('ArrowUp')
  if (behind) await p.evaluate(([behind, ahead]) => heat.racers.forEach((r, i) => { r.stand(heat.road.length - behind - (i && ahead) - [0, 0.5, -0.4, 1.1, 2.4][i], [0.4, 2.1, -1.5, 3.7, -3.4][i]); Object.assign(r, { markX: r.s, throttle: 1, ghost: 7 }) }), [behind, ahead])
  else await p.evaluate(() => { while (!heat.result && heat.clock < 119.8) { heat.step(0.1); if (heat.racers[0].s > 60) heat.racers[0].stand(5, 0) } })
  if (end !== 'none') {
    await p.locator('.finish-film').waitFor({ timeout: 40000 })
    if (end !== 'photo') { await p.waitForTimeout(900); await shot('film') }
    if (end === 'tap') await p.touchscreen.tap(width / 2, height / 2)
    if (end === 'key') await p.keyboard.press('KeyR')
    if (end === 'out' || end === 'photo') { await p.locator('.finish-film[data-now=photo]').waitFor(); await p.waitForTimeout(end === 'out' ? 420 : 200); await shot('photo') }
  }
  const result = JSON.parse(await p.locator('[data-result]').getAttribute('data-result', { timeout: 60000 }))
  await p.waitForTimeout(100)
  const log = await p.evaluate(() => window.log), long = (what) => { const k = log.findIndex((x) => x.what === what); return k < 0 ? 0 : (log[k + 1].now - log[k].now) / 1000 }
  assert.deepEqual(errors, []); await context.close()
  return { result, log: log.map((x) => x.what).join(' '), film: long('play'), photo: long('photo'), text: log.find((x) => x.what === 'photo')?.text, clicks: log.at(-1).clicks }
}
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
  for (const [w, h, skip] of [[390, 844, 'tap'], [1280, 720, 'key'], [844, 390, 'tap']]) {
    if (args.some((x) => x.startsWith('--width=')) && !args.includes('--width=' + w)) continue // one size at a time: --width=390
    const a = await play(w, h, 'out', { name: w === 844 ? 'winner' : 'desert', query: 'course=desert', ahead: w === 844 ? 3 : 0 })
    assert.equal(a.log, 'race play photo result'); assert(a.film + a.photo <= 5.1 && a.film > 3.5 && a.photo > 0.8, `${a.film} and ${a.photo} s`)
    assert(a.text.includes(['1st', '2nd', '3rd', '4th', '5th'][a.result.place - 1]), `${a.text} is number ${a.result.place}`); assert.equal(a.clicks, 1, 'one sound')
    const b = await play(w, h, skip, { query: 'course=mountain', name: 'mountain' })
    assert.equal(b.log, 'race play result', 'a skip goes straight to the results'); assert(b.film < 3); assert.equal(b.clicks, 0)
    console.log(`ok ${w} x ${h}: ${a.film.toFixed(2)} s of film, ${a.photo.toFixed(2)} s of photo; skipped by ${skip} after ${b.film.toFixed(2)} s`)
  }
  if (args.some((x) => x.startsWith('--width=')) && !args.includes('--width=0')) process.exitCode = 0 // --width=0: only what follows
  else {
  const still = await play(390, 844, 'photo', { reduce: true, quiet: true, name: 'still' }); assert.equal(still.log, 'race photo result'); near(still.photo, STILL, 0.12, 'the photo alone'); assert.equal(still.clicks, 0, 'muted')
  const bare = await play(390, 844, 'out', { bare: true, name: 'bare' }); assert.equal(bare.log, 'race play photo result')
  const late = await play(1280, 720, 'none', { behind: 0 }); assert(late.result.dnf); assert.equal(late.log, 'race result', 'no film for somebody who did not arrive')
  console.log(`ok reduced motion: only the photo, ${still.photo.toFixed(2)} s, silent when muted; out of time: no film`)
  }
} catch (e) { console.log('FAIL', e.message); process.exitCode = 1 } finally { await browser?.close(); await server.close() }
