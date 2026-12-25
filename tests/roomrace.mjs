// Three real browsers play a whole derby in one real room: lobby, riddle, drawing, training and guessing, race, podium, champion.
// In round 1 Bo's page is reloaded in the middle of the race. In round 2 Ann, the host, presses Leave, comes back as somebody new and watches. All three play round 3.
// It starts its own Worker and page server and calls no API. Run: node tests/roomrace.mjs [folder for pictures] [--rounds=1] [--train] [--odd]
//   --odd: one round up to GO with an empty paper, somebody who leaves while others guess, and somebody who comes in then.
//   --serve: only the two servers, with the real times, for tests/roomui.mjs http://127.0.0.1:4411. Stop it with Ctrl+C.
//   --train: a stand-in for the training server on this machine, free. Ann's clay is early, Bo's comes in the middle of the race, Cy's training fails.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { createServer as listen } from 'node:http'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const web = fileURLToPath(new URL('../web/', import.meta.url)), rooms = fileURLToPath(new URL('../rooms/', import.meta.url))
const { chromium } = createRequire(web + 'package.json')('playwright')
const { createServer } = await import(new URL('../web/node_modules/vite/dist/node/index.js', import.meta.url))
const { unstable_startWorker } = await import(new URL('../rooms/node_modules/wrangler/wrangler-dist/cli.js', import.meta.url))
const flags = process.argv.slice(2).filter((x) => x.startsWith('--')), out = process.argv.slice(2).find((x) => !x.startsWith('--'))
const rounds = Number(flags.find((x) => x.startsWith('--rounds='))?.slice(9) ?? 3), live = flags.includes('--train'), odd = flags.includes('--odd'), serve = flags.includes('--serve')
if (out) mkdirSync(out, { recursive: true })
const WEB = 4411, ROOM = 8811, API = 4412, origin = `http://127.0.0.1:${WEB}`
// Short phases, but the race and its countdown are as they are for players.
const TIMES = { riddle: 2500, draw: odd ? 22000 : 60000, redraw: 2600, guess: 1600, answer: 3000, train: 25000, clay: 5000, tail: 12000, race: 75000, vote: 40000, podium: 60000 }
const errors = [], began = Date.now(), log = (...x) => console.log(`${((Date.now() - began) / 1000).toFixed(0).padStart(4)} s`, ...x)
const need = (ok, why) => assert.ok(ok, why)

/** Answers like server/app.py, with a computer animal instead of a trained one. */
function startApi() {
  const file = (name) => readFileSync(web + 'public/fixtures/' + name), made = new Map(), asked = { failed: false }
  const http = listen((req, res) => {
    const say = (status, body, type = 'application/json') => { res.writeHead(status, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Content-Type': type }); res.end(body) }
    const [, kind, id = ''] = req.url.split('?')[0].split('/'), one = made.get(id.replace('.glb', ''))
    if (req.method === 'OPTIONS') return say(204)
    if (kind === 'creatures' && req.method === 'POST') {
      let body = ''
      req.on('data', (x) => (body += x)).on('end', () => {
        const id = (made.size + 1).toString(16).repeat(32), { riddle_id, doodle } = JSON.parse(body)
        made.set(id, { at: Date.now(), riddle_id, doodle, fails: asked.failed, clay: made.size === 0 })
        say(200, JSON.stringify({ id }))
      })
      return
    }
    if (kind === 'creatures' && one) {
      const t = (Date.now() - one.at) / 1000, done = one.fails ? t > 2 : t > 6
      const events = JSON.parse(file('workshop.json')).events.filter((e) => e.t / 3 < t && (!one.fails || e.t < 6)).map((e) => ({ ...e, data: { ...e.data, frames: undefined, flop: undefined } }))
      const animal = JSON.parse(file(`rivals-${one.riddle_id}.json`))[0]
      return say(200, JSON.stringify({ events, done, creature: done && !one.fails ? { ...animal, id, cpu: false, doodle: one.doodle, cutout: one.doodle, skin_url: `/skins/${id}.glb` } : null }))
    }
    if (kind === 'skins' && one) return one.clay ? say(200, file('skins/camel.glb'), 'model/gltf-binary') : say(202, '')
    say(404, '{}')
  })
  http.listen(API, '127.0.0.1')
  return { failNext() { asked.failed = true }, bake() { for (const x of made.values()) x.clay = true }, close: () => http.close() }
}
const api = live ? startApi() : undefined
const worker = await unstable_startWorker({
  config: rooms + 'wrangler.jsonc',
  bindings: { TIMES: { type: 'json', value: serve ? {} : TIMES }, ORIGINS: { type: 'plain_text', value: origin }, API: { type: 'plain_text', value: '' } },
  dev: { server: { hostname: '127.0.0.1', port: ROOM }, inspector: false, persist: false, watch: false, logLevel: 'error' },
})
await worker.ready
const server = await createServer({
  root: web, envDir: false, cacheDir: web + 'node_modules/.vite-race', logLevel: 'error', server: { hmr: false, host: '127.0.0.1', port: WEB, strictPort: true, watch: null },
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify(live ? `http://127.0.0.1:${API}` : ''), 'import.meta.env.VITE_ROOMS_URL': JSON.stringify(`http://127.0.0.1:${ROOM}`), 'import.meta.env.VITE_SUPABASE_URL': '""' },
})
const session = JSON.parse(readFileSync(web + 'public/fixtures/workshop.json'))
for (const e of session.events) e.t *= 0.35 // the recorded training, quicker
let browser, jumped = false, people = []

/** Runs in every page before the game: keeps the last thing the room said, and how far each remote animal moves between two pictures. */
function watch() {
  window.heat = null // makes the race show its numbers
  const Real = window.WebSocket
  window.WebSocket = class extends Real {
    constructor(...x) {
      super(...x)
      this.addEventListener('message', ({ data }) => { if (typeof data !== 'string') return; const m = JSON.parse(data); if (m.you) window.you = m.you; if (m.room) window.room = m.room })
    }
  }
  const seen = (window.seen = { most: 0, at: null, frames: [], big: [], extra: 0 })
  let race, was, clock, last = performance.now()
  requestAnimationFrame(function look(now) {
    if (window.room?.phase !== 'race') window.heat = null // the last round's animals are gone
    const { heat } = window
    if (heat && heat.clock > 0) {
      const places = heat.racers.map((r) => ({ remote: r.remote, s: r.s, p: Array.from(r.data.qpos.slice(0, 3)) }))
      if (race === heat && was) places.forEach((x, i) => {
        const far = Math.hypot(...x.p.map((v, k) => v - was[i].p[k]))
        if (x.remote && was[i].remote) seen.extra = Math.max(seen.extra, far / Math.max(1, 4.2 * (heat.clock - clock))) // a long picture may hold as much as a fast runner covers in it
        if (x.remote && was[i].remote && far > 1) seen.big.push({ time: (heat.clock - clock).toFixed(2), i, clock: heat.clock.toFixed(2), picture: Math.round(now - last), far: far.toFixed(2), from: was[i].s, to: heat.racers[i].s, pose: heat.racers[i].snaps.map((p) => +p.t.toFixed(2)) })
        if (x.remote && was[i].remote && far > seen.most) { seen.most = far; seen.at = `racer ${i} at ${heat.clock.toFixed(1)} s, ${(heat.clock - clock).toFixed(2)} s after the picture before` }
      })
      if (race === heat) seen.frames.push(now - last)
      // When GO was, by this phone. A late picture shows an old clock, so the freshest one counts.
      const go = Date.now() / 1000 - heat.clock
      window.go = race === heat ? Math.min(window.go, go) : go
      // Who drives what, and when that changed: to read a jump by.
      places.forEach((x, i) => { if (race !== heat || !was || was[i].remote !== x.remote) (seen.drove ??= []).push(`${heat.clock.toFixed(2)} s ${window.room.players[i].name} ${x.remote ? 'elsewhere' : 'here'} at ${x.s.toFixed(1)} m, picture ${Math.round(now - last)} ms`) })
      race = heat
      was = places
      clock = heat.clock
    } else was = undefined
    last = now
    requestAnimationFrame(look)
  })
}
class Person {
  constructor(name, size, animal) { Object.assign(this, { name, size, animal, phone: size[0] !== 1280 }) }
  async open() {
    const [width, height] = this.size
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: this.phone, isMobile: this.phone })
    await context.addInitScript(watch)
    await context.route('**/fixtures/workshop.json', (r) => r.fulfill({ json: session }))
    const p = (this.p = await context.newPage())
    p.setDefaultTimeout(30000)
    p.on('pageerror', (e) => errors.push(`${this.name}: ${e.message}`))
    p.on('console', (m) => { if (/Race stopped|Player body/.test(m.text())) { bodies.push(`${this.name}: ${m.text()}`); log(bodies.at(-1)) } if (m.type() === 'error' && !/WebSocket|ERR_/.test(m.text()) && !(live && /status of 404/.test(m.text())) /* the stand-in has no voices */) errors.push(`${this.name}: ${m.text().slice(0, 300)}`) })
    p.on('dialog', (d) => void d.accept())
    this.cdp = await context.newCDPSession(p)
  }
  shot(name) { return out ? this.p.screenshot({ path: `${out}/${name}-${this.size[0]}.jpg`, type: 'jpeg', quality: 82 }).catch(() => {}) : undefined }
  room() { return this.p.evaluate(() => window.room) }
  async until(check, what, ms = 60000, arg) { await this.p.waitForFunction(check, arg, { timeout: ms, polling: 100 }).catch(() => { throw Error(`${this.name} waited in vain for ${what}`) }) }
  phase(phase, round, ms) { return this.until(([phase, round]) => window.room?.phase === phase && window.room.round === round, `${phase} ${round}`, ms, [phase, round]) }
  async join(code) {
    await this.p.goto(code ? `${origin}/?room=${code}` : origin)
    if (!code) await this.p.getByRole('button', { name: 'Create room' }).click()
    await this.p.getByLabel('Your name').fill(this.name)
    await this.p.locator('dialog').getByRole('button', { name: code ? 'Join room' : 'Create room' }).click()
    await this.until(() => !!window.room, 'the room')
  }
  /** What the brief asks of every screen: thumbs fit, words can be read, nothing slides sideways. */
  async fits(screen) {
    const bad = await this.p.evaluate(() => {
      const shown = (e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 1 && b.height > 1 && b.right > 0 && b.left < innerWidth && b.bottom > 0 && b.top < innerHeight && s.visibility !== 'hidden' && s.opacity !== '0' && !e.closest('[aria-hidden=true]') }
      const out = []
      for (const b of document.querySelectorAll('button, input, a')) if (shown(b)) {
        const r = b.getBoundingClientRect()
        if (Math.min(r.width, r.height) < 47.5) out.push(`${b.ariaLabel || b.innerText || b.className} is ${r.width.toFixed(0)} x ${r.height.toFixed(0)}`)
        if (r.left < -1 || r.right > innerWidth + 1) out.push(`${b.ariaLabel || b.innerText} is cut off`)
      }
      for (const e of document.querySelectorAll('body *')) if ([...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && shown(e)) { const size = parseFloat(getComputedStyle(e).fontSize); if (size > 0 && size < 13.9) out.push(`"${e.textContent.trim().slice(0, 20)}" is ${size} px`) }
      if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`the page is ${document.documentElement.scrollWidth} wide`)
      return out
    })
    if (bad.length) small.push(`${screen} ${this.size[0]}: ${[...new Set(bad)].join('; ')}`)
  }
  async draw() {
    const board = this.p.locator('.board-sheet canvas[data-tool]')
    await board.waitFor()
    const b = await board.boundingBox(), at = ([u, v]) => [b.x + b.width * u, b.y + b.height * v]
    const [dx, dy] = { Ann: [0, 0], Bo: [0.05, -0.06], Cy: [-0.05, 0.05] }[this.name]
    for (const line of [[[.25, .45], [.7, .45], [.7, .62], [.25, .62], [.25, .45]], [[.32, .62], [.32, .85]], [[.62, .62], [.62, .85]], [[.7, .45], [.82, .3]]]) {
      const points = line.map(([u, v]) => at([u + dx, v + dy]))
      if (this.phone) {
        const touch = (type, touchPoints) => this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
        await touch('touchStart', [{ x: points[0][0], y: points[0][1] }])
        for (let i = 1; i < points.length; i++) for (let k = 1; k <= 6; k++) await touch('touchMove', [{ x: points[i - 1][0] + ((points[i][0] - points[i - 1][0]) * k) / 6, y: points[i - 1][1] + ((points[i][1] - points[i - 1][1]) * k) / 6 }])
        await touch('touchEnd', [])
      } else {
        await this.p.mouse.move(...points[0]); await this.p.mouse.down()
        for (const q of points.slice(1)) await this.p.mouse.move(...q, { steps: 6 })
        await this.p.mouse.up()
      }
    }
  }
  async handIn(round, picture) {
    if (picture) { await this.shot('draw') } // the board has its own tests
    await this.p.getByRole('button', { name: 'Done', exact: true }).click()
    await this.p.getByLabel('Your animal').fill(this.animal)
    if (picture) { await this.p.waitForTimeout(500); await this.shot('name'); await this.fits('name') }
    await this.p.getByRole('button', { name: 'That’s it!' }).click()
    await this.until(() => window.room.players.find((x) => x.id === window.you)?.drawn, 'the room to have the drawing')
  }
  /** Guesses until the race: other people's drawings right, the rest wrong. */
  async guess(people, picture) {
    let done = '', drawn = false
    for (;;) {
      const now = await this.p.evaluate(() => ({ phase: room.phase, d: room.doodle && { artist: room.doodle.artist, at: room.doodle.startsAt, answer: room.doodle.answer }, you, names: room.players.map((x) => [x.id, x.name]) }))
      if (now.phase !== 'reveal') return
      if (now.d && !now.d.answer && `${now.d.at}` !== done) {
        done = `${now.d.at}`
        const artist = Object.fromEntries(now.names)[now.d.artist], friend = people.find((x) => x.name === artist)
        if (picture && !drawn && now.d.artist !== now.you) { drawn = true; await this.p.waitForTimeout(900); await this.shot('guess'); await this.fits('guess') }
        if (now.d.artist !== now.you) {
          const box = this.p.getByLabel('Your guess')
          await box.fill(friend ? friend.animal : 'sausage', { timeout: 1500 }).then(() => this.p.keyboard.press('Enter')).catch(() => {})
        }
      }
      await this.p.waitForTimeout(150)
    }
  }
  /** Two thumbs: steers where the pad points, sprints when it is full. Stops when the race is over or `go` says so. */
  async race(round, go = () => false) {
    const touches = new Map(), [w, h] = this.size, home = [w * 0.22, h * 0.8]
    const touch = (type) => this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...touches].map(([id, [x, y]]) => ({ id, x, y })) })
    let steering = 0, sprinting = false, running = false
    for (;;) {
      const now = await this.p.evaluate(() => {
        const free = [...document.querySelectorAll('.steering b')].findIndex((b) => b.classList.contains('free')), key = document.querySelector('.boost')?.getBoundingClientRect()
        return { phase: room.phase, round: room.round, clock: window.heat?.clock ?? -9, way: free < 0 ? 0 : free ? 1 : -1, tap: !!document.querySelector('.boost.now'), energy: parseFloat(document.querySelector('.boost em i')?.style.width) || 0, key: key && [key.x + key.width / 2, key.y + key.height / 2], away: !!document.querySelector('.thumbs.away') || !document.querySelector('.thumbs'), ball: !!document.querySelector('.throw:enabled') }
      })
      const over = now.phase !== 'race' || now.round !== round || go(now)
      if (!this.phone && running !== (!over && !now.away && now.clock > -1)) await this.p.keyboard[(running = !running) ? 'down' : 'up']('ArrowUp')
      if (over || now.away) { now.way = 0; now.tap = false; now.energy = 0 }
      if (now.way !== steering) {
        if (this.phone) {
          if (!steering) { touches.set(1, home); await touch('touchStart') }
          if (now.way) { touches.set(1, [home[0] + 44 * now.way, home[1]]); await touch('touchMove') } else { touches.delete(1); await touch('touchEnd') }
        } else for (const [key, way] of [['ArrowLeft', -1], ['ArrowRight', 1]]) await this.p.keyboard[now.way === way ? 'down' : 'up'](key)
        steering = now.way
      }
      const want = now.tap || (sprinting ? now.energy > 12 : now.energy > 95)
      if (want !== sprinting) {
        if (this.phone) { if (want) touches.set(2, now.key); else touches.delete(2); await touch(want ? 'touchStart' : 'touchEnd') } else await this.p.keyboard[want ? 'down' : 'up']('ShiftLeft')
        sprinting = want
      }
      if (over) return now
      if (now.ball && Math.random() < 0.2) await (this.phone ? this.p.locator('.throw').dispatchEvent('click') : this.p.keyboard.press('f'))
      await this.p.waitForTimeout(120)
    }
  }
}
const bodies = [] // what everybody's own animal wears
const small = [] // buttons and words that are too small, by screen
const same = async (people, round) => {
  const seen = await Promise.all(people.map((x) => x.p.evaluate(() => JSON.stringify({ results: room.results.map((r) => [r.player, r.place, r.time, r.falls]), points: room.players.map((x) => [x.id, x.points]) }))))
  assert.equal(new Set(seen).size, 1, `round ${round}: everybody has the same result\n${seen.join('\n')}\n`)
  // And what they read on the podium is that result.
  for (const x of people) {
    await x.p.locator('.showtime h1').waitFor()
    const [text, place, row] = await x.p.evaluate(() => [document.querySelector('.showtime h1').innerText, room.results.find((r) => r.player === you), [...document.querySelectorAll('.standee')].map((e) => e.innerText)])
    if (place?.time) need(text.includes(['1st', '2nd', '3rd', '4th', '5th'][place.place - 1]), `${x.name} reads "${text}" and is number ${place.place}`)
    assert.equal(row.length, 5)
  }
  const { results, players } = await people[0].room()
  log(`round ${round}:`, results.map((r) => `${players.find((p) => p.id === r.player).name} ${r.time?.toFixed(1) ?? 'not in time'}`).join(', '))
  return results
}

try {
  await server.listen()
  if (serve) { log(`ready: ${origin}`); await new Promise((done) => process.once('SIGINT', done)); process.exit() }
  browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] })
  const ann = new Person('Ann', [1280, 720], 'horse'), bo = new Person('Bo', [390, 844], 'teapot'), cy = new Person('Cy', [844, 390], 'octopus'), all = [ann, bo, cy]
  people = all
  for (const x of all) await x.open()
  await ann.join()
  const { code } = await ann.room()
  await bo.join(code)
  await cy.join(code)
  await ann.until(() => window.room.players.length === 3, 'three people')
  await ann.p.waitForTimeout(600)
  for (const x of all) { await x.shot('lobby'); await x.fits('lobby') }
  assert.equal(await bo.p.getByRole('button', { name: 'Draw and race' }).count(), 0, 'only the host chooses')
  for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) { // the host may hold a phone too
    await ann.p.setViewportSize({ width, height })
    ann.size = [width, height]
    await ann.p.waitForTimeout(150)
    if (width < 1280) { await ann.shot('lobby-host'); await ann.fits('lobby of the host') }
  }
  log('in the lobby')
  await ann.p.getByRole('button', { name: 'Draw and race' }).click()

  if (odd) {
    await Promise.all(all.map((x) => x.phase('draw', 1)))
    for (const x of [ann, cy]) { await x.p.bringToFront(); await x.draw(); await x.handIn(1) }
    await cy.phase('reveal', 1) // Bo's time runs out on an empty paper
    const gone = await cy.p.evaluate(() => you)
    await cy.p.getByRole('button', { name: 'Leave' }).click()
    await cy.p.getByRole('button', { name: 'Create room' }).waitFor()
    await ann.until((gone) => window.room.players.find((p) => p.id === gone).left, 'Cy as gone', 4000, gone)
    const says = await ann.p.evaluate((gone) => { const card = document.querySelectorAll('.g-card')[room.players.findIndex((p) => p.id === gone)].querySelector('.g-state'); return [getComputedStyle(card, '::after').content, getComputedStyle(card).fontSize] }, gone)
    assert.deepEqual(says, ['"Left"', '0px'], 'the card says Left, not Rejoining')
    await ann.shot('left')
    // Somebody new sees the guessing, and has something to look at after it.
    await cy.p.evaluate(() => { window.room = window.you = undefined })
    cy.name = 'Dee'
    await cy.join(code)
    need(!(await cy.room()).players.some((p) => p.name === 'Dee'), 'Dee is not in the row yet')
    await cy.p.waitForTimeout(900)
    await cy.shot('late')
    await cy.fits('late')
    await Promise.all(all.map((x) => x.phase('race', 1)))
    await bo.p.getByText(/No doodle\? This \w+ runs for you!/).waitFor()
    await cy.p.getByText('You are in for the next round!').waitFor()
    await bo.shot('lent')
    await bo.until(() => window.heat?.clock > 1, 'GO')
  } else for (let round = 1; round <= rounds; round++) {
    const first = round === 1
    await Promise.all(all.map((x) => x.phase('riddle', round)))
    if (first) { await ann.p.waitForTimeout(500); await Promise.all(all.map(async (x) => { await x.shot('riddle'); await x.fits('riddle') })) }
    await Promise.all(all.map((x) => x.phase('draw', round)))
    for (const x of all) { await x.p.bringToFront(); await x.draw() }
    await ann.handIn(round, first)
    if (first) { await ann.p.waitForTimeout(2500); await ann.shot('camp'); await ann.fits('camp') }
    await bo.handIn(round, first)
    if (first) { await bo.p.waitForTimeout(1500); await bo.shot('camp'); await bo.fits('camp') }
    api?.failNext()
    await cy.handIn(round, first)
    if (first) await cy.shot('camp')
    log(`round ${round}: three drawings are in`)
    await Promise.all(all.map((x) => x.guess(all, first)))
    await Promise.all(all.map((x) => x.phase('race', round)))
    const seeds = await Promise.all(all.map((x) => x.p.evaluate(() => [room.courseId, room.courseSeed, room.raceStartsAt].join())))
    assert.equal(new Set(seeds).size, 1)
    await Promise.all(all.map((x) => x.until(() => window.heat && window.heat.clock > -8 && window.heat.clock < 5, 'the race to show', 15000)))
    const told = first && live ? cy.p.getByText(/Your doodle is still in training\. Race this \w+ today!/).waitFor({ timeout: 6000 }) : undefined // one friendly line before GO
    const ready = await Promise.all(all.map((x) => x.p.evaluate(() => window.heat.clock)))
    log(`round ${round}: the track shows ${ready.map((t) => (-t).toFixed(1)).join(', ')} s before GO`)
    need(ready.every((t) => t < 0), 'the track is there before GO')
    await ann.p.waitForTimeout(600)
    if (first) await Promise.all(all.map(async (x) => { await x.shot('start'); await x.fits('start') }))
    await Promise.all(all.map((x) => x.until(() => window.heat.clock > 0, 'GO')))
    await ann.p.waitForTimeout(1500)
    const go = await Promise.all(all.map((x) => x.p.evaluate(() => window.go)))
    need(Math.max(...go) - Math.min(...go) < 0.15, `everybody hears GO together, within ${(1000 * (Math.max(...go) - Math.min(...go))).toFixed(0)} ms`)

    if (live) {
      assert.match(await cy.p.evaluate(() => room.players.find((p) => p.id === you).creatureId), /^cpu-/, 'Cy races a ready-made animal')
      await told.catch(() => { throw Error('Cy was not told') })
    }
    const id = (x) => x.p.evaluate(() => you)
    if (first) {
      const me = await id(bo), driving = Promise.all([ann.race(round), cy.race(round)])
      await bo.race(round, (now) => now.clock > 9)
      await Promise.all(all.map(async (x) => { await x.shot('race'); await x.fits('race') }))
      const before = await bo.p.evaluate(() => { const r = heat.racers[heat.me]; return { s: r.s, bytes: r.data.qpos.length, clock: heat.clock } })
      await bo.p.reload()
      await bo.p.locator('.r-lineup li').first().waitFor() // something to look at while the track is built
      await bo.shot('lineup')
      await bo.until(() => window.heat && window.heat.clock > 0 && !window.heat.racers[window.heat.me].remote && window.heat.race.time > 1, 'its animal back')
      const after = await bo.p.evaluate(() => { const r = heat.racers[heat.me]; return { s: r.s, bytes: r.data.qpos.length, clock: heat.clock, you: window.you, mine: room.players[heat.me].id } })
      assert.equal(after.you, me, 'the same place')
      assert.equal(after.mine, me)
      assert.equal(after.bytes, before.bytes, 'the same animal')
      need(after.s > before.s - 1, `it went on without Bo: from ${before.s.toFixed(1)} m to ${after.s.toFixed(1)} m`)
      log(`Bo reloaded at ${before.clock.toFixed(1)} s and ${before.s.toFixed(0)} m, and is back at ${after.clock.toFixed(1)} s and ${after.s.toFixed(0)} m`)
      if (live) {
        await bo.p.waitForTimeout(500)
        assert.equal(bodies.at(-1), 'Bo: Player body: puffed drawing', 'no clay yet')
        api.bake()
        await bo.until(() => window.heat.clock > 0, 'the race')
        for (let i = 0; i < 80 && bodies.at(-1) !== 'Bo: Player body: clay sculpture'; i++) await bo.p.waitForTimeout(100)
        assert.equal(bodies.at(-1), 'Bo: Player body: clay sculpture', 'the clay comes in the middle of the race')
        need((await bo.room()).phase === 'race', 'while it runs')
        await bo.shot('clay')
      }
      await bo.p.waitForTimeout(800)
      const [mine, theirs] = await Promise.all([bo, ann].map((x) => x.p.evaluate((me) => { const i = room.players.findIndex((p) => p.id === me), r = heat.racers[i]; return { s: r.s, remote: r.remote } }, me)))
      need(!mine.remote && theirs.remote && Math.abs(mine.s - theirs.s) < 2, `both see it in the same place: ${mine.s.toFixed(1)} and ${theirs.s.toFixed(1)} m`)
      await Promise.all([driving, bo.race(round)])
    } else if (round === 2) {
      const old = await id(ann), driving = Promise.all([bo.race(round), cy.race(round)])
      await ann.race(round, (now) => now.clock > 8)
      const before = await cy.p.evaluate(() => heat.racers.map((r) => r.s))
      await ann.p.getByRole('button', { name: 'Leave' }).click()
      await ann.p.getByRole('button', { name: 'Create room' }).waitFor()
      await bo.until((old) => window.room.host === window.you && window.room.players.find((p) => p.id === old)?.left, 'the flag, and Ann as gone', 5000, old)
      await bo.p.waitForTimeout(1500)
      const after = await cy.p.evaluate(() => heat.racers.map((r) => r.s))
      after.forEach((s, i) => need(s > before[i] + 1 || s > 80, `racer ${i} runs on after the host left: ${before[i].toFixed(1)} to ${s.toFixed(1)} m`))
      assert.equal(await bo.p.evaluate(() => heat.racers.filter((r) => !r.remote).length), 4, 'Bo drives the bots and Ann’s animal')
      log('Ann left; Bo drives on')
      // She comes back as somebody new, watches, and plays the next round.
      await ann.p.evaluate(() => { window.room = undefined })
      await ann.join(code)
      await ann.p.getByText('Watching', { exact: true }).waitFor()
      await ann.p.waitForTimeout(1500)
      need(await ann.p.evaluate(() => heat.racers.every((r) => r.remote) && !document.querySelector('.thumbs')), 'she only watches')
      await ann.shot('watch')
      await driving
    } else await Promise.all(all.map((x) => x.race(round)))

    await Promise.all(all.map((x) => x.phase('podium', round, 90000)))
    if (first) await cy.shot('finish')
    await Promise.all(all.map((x) => x.p.locator('.showtime').waitFor({ timeout: 45000 })))
    const results = await same(all, round)
    need(results.filter((r) => r.time).length >= 3, 'most of them arrive')
    if (first) {
      await ann.p.waitForTimeout(5200)
      await Promise.all(all.map(async (x) => { await x.shot('podium'); await x.fits('podium') }))
      for (const x of all) await x.p.getByRole('button', { name: /^Vote for/ }).first().click()
      await Promise.all(all.map((x) => x.until(() => window.room.awards.some((a) => a.kind === 'votes'), 'the votes')))
      await same(all, round)
    }
    const host = all[(await Promise.all(all.map((x) => x.p.evaluate(() => room.host === you)))).indexOf(true)]
    if (round < rounds || rounds === 3) await host.p.getByRole('button', { name: round === 3 ? 'Who won the cup?' : 'Next round' }).click()
  }
  if (rounds === 3 && !odd) {
    await Promise.all(all.map((x) => x.phase('champion', 3)))
    await Promise.all(all.map((x) => x.p.getByRole('heading', { name: /cup/ }).waitFor()))
    await ann.p.waitForTimeout(3500)
    await Promise.all(all.map(async (x) => { await x.shot('champion'); await x.fits('champion') }))
    const said = await Promise.all(all.map((x) => x.p.locator('.showtime h1').innerText())), { players } = await ann.room()
    const best = players.filter((p) => !p.bot).sort((a, b) => b.points - a.points)[0].name
    all.forEach((x, i) => need(x.name === best ? said[i] === 'You won the cup!' : said[i] === `${best} wins the cup!`, `${x.name} reads: ${said[i]}`))
    log(`the cup goes to ${best}`)
  }
  if (!odd) await moves(all)
  need(!jumped, 'no animal jumps')
  assert.deepEqual(errors, [])
  assert.deepEqual(small, [], 'buttons and words are big enough')
  log('ok')
} catch (e) {
  for (const [i, c] of (browser?.contexts() ?? []).entries()) for (const p of c.pages()) if (out) await p.screenshot({ path: `${out}/failed-${i}.jpg`, type: 'jpeg' }).catch(() => {})
  await moves(people).catch(() => {})
  console.log('FAIL', e.message, errors.length ? `\npage errors: ${errors.join('\n')}` : '', small.length ? `\ntoo small: ${small.join('\n')}` : '')
  process.exitCode = 1
} finally {
  await browser?.close()
  await server.close()
  await worker.dispose()
  api?.close()
}

/** How smoothly everybody saw the others. */
async function moves(all) {
  for (const x of all) {
    const seen = await x.p.evaluate(() => ({ ...seen, frames: seen.frames.slice(10).sort((a, b) => a - b) })), at = (q) => (seen.frames[Math.floor(seen.frames.length * q)] ?? 0).toFixed(0)
    log(`${x.name}: a remote animal moved at most ${seen.most.toFixed(2)} m between two pictures (${seen.at}); picture middle ${at(0.5)} ms, p95 ${at(0.95)} ms`)
    if (seen.big.length) log(`  more than 1 m only in long pictures: ${seen.big.slice(0, 8).map((x) => `${x.far} m in ${x.time} s`).join(', ')}`)
    if (seen.extra >= 1) {
      jumped = true
      for (const b of seen.big.filter((b) => b.far > 4.2 * b.time)) log(`  JUMP racer ${b.i} at ${b.clock} s from ${b.from.toFixed(1)} to ${b.to.toFixed(1)} m, poses ${b.pose}`)
    }
    if (seen.drove) log(`  ${seen.drove.slice(-9).join(' | ')}`)
  }
}
