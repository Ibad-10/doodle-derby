import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from '../web/node_modules/playwright/index.mjs'
import { createServer } from '../web/node_modules/vite/dist/node/index.js'
import load from '../web/node_modules/@mujoco/mujoco/mujoco.js'
import { Racer } from '../web/src/sim.js'
import { rehearsal, replay, setting } from '../web/src/camp/replay.ts'
import session from '../web/public/fixtures/workshop.json' with { type: 'json' }

const { creature, events } = session
const dive = events.find(e => e.i === 18)
const best = events.find(e => e.i === 29)
const mj = await load()
for (const legs of [0, 1, 2, 3, 4, 6, 8]) {
  const r = new Racer(mj, rehearsal(creature, 'test', legs, ''))
  assert.equal(r.data.qpos.length, 7 + (legs ? 3 * legs : 12))
  assert.equal(r.shapes().filter(s => s.body > 1 && s.kind === 'sphere').length, legs)
  r.dispose()
}
assert.equal(setting({ id: 'mountain' }), 'snow')
assert.equal(setting({ id: 'desert' }), 'desert')
assert.equal(setting({ id: 'lake', track: [['sand', 12], ['ice', 12]] }), 'desert')
const play = replay(19)
assert.equal(play(0).kind, 'wake')
assert.equal(play(95).kind, 'wake')
assert.equal(play(96, [], true).kind, 'walk')
assert.equal(play(98, [], true).kind, 'line')
const live = replay(19)
assert.equal(live(0, [{ ...dive, i: 1, data: { frames: [[0]], flop: [[NaN]] } }]).kind, 'wake')
assert.equal(live(90, [dive]).kind, 'flop')
assert.deepEqual(live(91, [dive, best]).q, dive.data.flop[20])
assert.equal(live(93, [dive, best]).kind, 'run')
assert.equal(live(192, events, true).kind, 'walk')
assert.deepEqual(live(193, events, true).q, best.data.frames[25])
assert.equal(live(194, events, true).kind, 'line')
assert.equal(replay(13)(0, [dive]).kind, 'wake')
assert.equal(replay(19)(0, [best], true, true).kind, 'line')
const burst = replay(19)
assert.equal(burst(1, events).kind, 'flop')
assert.equal(burst(4, events).kind, 'run')
assert.equal(burst(8, events).kind, 'flop')
console.log('Rigs, courses, late clips, short and long waits, bad poses and immediate exit OK')

const shots = process.argv.includes('--shots')
const root = fileURLToPath(new URL('../web/', import.meta.url))
const server = await createServer({
  root, envDir: false, configFile: false, server: { host: '127.0.0.1', port: 0, hmr: false },
  define: { 'import.meta.env.VITE_API_URL': 'window.campApi' },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-webgl', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ baseURL: server.resolvedUrls.local[0], hasTouch: true })
  const errors = []
  await page.addInitScript(() => { window.campApi = location.search === '?live' ? '/mock' : '' })
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.setDefaultTimeout(15000)
  const at = (name) => page.getByRole('button', { name, exact: true })
  const shot = async name => {
    if (shots) await page.screenshot({ path: `${root}src/camp/${name}.png` })
  }
  let asked, mode = 'busy', polls = 0, posts = 0, skins = 0, warmed = 0
  const jokes = ['Four legs, all the same length. Did you use a ruler?', 'I have seen tables with more bounce.']
  // Every look and step the camp goes through, in order.
  await page.addInitScript(() => {
    window.steps = []
    new MutationObserver(() => {
      const d = document.querySelector('.camp')?.dataset, now = d && `${d.step}/${d.skin}`
      if (now && window.steps.at(-1) !== now) window.steps.push(now)
    }).observe(document, { subtree: true, childList: true, attributes: true })
  })
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.hostname !== '127.0.0.1') return route.abort()
    if (!url.pathname.startsWith('/mock/')) return route.continue()
    if (url.pathname === '/mock/warm') { warmed++; return route.fulfill({ json: { ok: true } }) }
    if (url.pathname === '/mock/creatures') {
      posts++
      asked = route.request().postDataJSON()
      if (mode === 'busy') return route.fulfill({ status: 429, body: 'GPU limit 123' })
      return route.fulfill({ json: { id: 'mine' } })
    }
    if (url.pathname === '/mock/creatures/mine') {
      if (mode === 'lost') return route.fulfill({ status: 500 })
      if (mode === 'found') return route.fulfill({ json: { events: [{ ...events[0], data: { ...events[0].data, legs: 4 } }], done: false, creature: null } })
      if (mode === 'failed') return route.fulfill({ json: { events: [], done: true, creature: null } })
      if (!polls++) return route.fulfill({ json: { events: [events[0], { i: 1, t: 1, type: 'roast', text: jokes[0] }, { i: 2, t: 1, type: 'roast', text: jokes[1] }, ...(mode === 'broken' ? [] : [{ i: 3, type: 'sculpture' }]), dive], done: false, creature: null } })
      if (mode === 'wait') return route.fulfill({ json: { events: [], done: false, creature: null } })
      return route.fulfill({ json: { events: [best], done: true, creature: { ...creature, id: 'mine', skin_url: mode === 'broken' ? null : '/skins/mine.glb' } } })
    }
    if (url.pathname === '/mock/skins/mine.glb') {
      if (!skins++) return route.fulfill({ status: 202 })
      return route.fulfill({ path: `${root}public/fixtures/skins/camel.glb` })
    }
    return route.fulfill({ status: 404 })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  for (mode of ['busy', 'failed']) {
    await page.goto('/camp.html?live')
    await at('Race a ready-made animal').waitFor()
    assert.doesNotMatch(await page.locator('body').innerText(), /GPU|jobs?|123|session|training stopped early/i)
    if (mode === 'failed') await shot('camp-failed')
    await at('Race a ready-made animal').click()
    await at('Start race').waitFor()
  }
  assert.equal(posts, 2)
  mode = 'wait'
  await page.goto('/camp.html?live')
  await page.locator('.camp-guess').getByText(`${Math.round(events[0].data.guesses[0].confidence * 100)}%`).first().waitFor()
  assert.equal(await at('Cheer!').count(), 0)
  await page.waitForTimeout(1300)
  await shot('camp-guess')
  for (const joke of jokes) await page.locator('.camp-tip').getByText(joke).waitFor()
  await shot('camp-roast')
  await page.locator('[data-skin="clay"][data-beat="flop"]').waitFor()
  await at('Cheer!').click()
  await page.getByText('Go, go, go!').waitFor()
  await shot('camp-cheer')
  assert.equal(skins, 2)
  await page.locator('[data-beat="run"]').waitFor()
  mode = 'done'
  await page.locator('[data-skin="clay"][data-beat="walk"]').waitFor()
  await at('Start race').waitFor()
  assert.equal(posts, 3)
  const steps = await page.evaluate(() => window.steps)
  assert.deepEqual(steps.filter(s => !/^clay\//.test(s)), ['guess/paper', 'roast/paper', 'train/clay'], steps.join(' '))
  mode = 'broken'; polls = 0
  await page.goto('/camp.html?live')
  await page.locator('[data-skin="doodle"][data-step="train"]').waitFor({ timeout: 25000 }) // no clay will come: the drawing trains
  await at('Start race').waitFor({ timeout: 25000 })
  assert.equal(posts, 4); posts = 3
  // After a lost connection, correcting the legs still trains a new body.
  mode = 'lost'
  await page.goto('/camp.html?live')
  await at('Try again').waitFor({ timeout: 30000 })
  mode = 'found'
  await at('Try again').click()
  await at('4 legs?').click()
  await at('One fewer leg').click()
  await at('Fix it').click()
  await page.waitForTimeout(1500)
  assert.equal(asked.legs, 3)
  posts = 3
  console.log('Limit, failed training, ready-made fallback, flop, cheer, late clay, run, walk and missing rivals OK')

  if (shots) {
    for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
      await page.setViewportSize({ width, height })
      for (const legs of [0, 2, 4, 8]) {
        await page.goto(`/camp.html?legs=${legs}&course=${legs % 4 || !legs ? 'mountain' : 'desert'}`)
        await page.locator('[data-skin="clay"]').waitFor()
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(650)
        const b = await at('Cheer!').boundingBox()
        assert.ok(b.height >= 44 && b.y + b.height <= height)
        await shot(`camp-${width}-${legs}`)
      }
    }
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/camp.html?compact&legs=2&wait=3')
  await page.locator('[data-skin="clay"]').waitFor()
  assert.equal(await page.getByRole('button').count(), 0)
  const still = await page.screenshot()
  await page.waitForTimeout(350)
  assert.ok(still.equals(await page.screenshot()))
  await shot('camp-compact')
  await page.locator('[data-beat="line"]').waitFor()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/camp.html?wait=2')
  await page.locator('[data-beat="walk"]').waitFor()
  await page.locator('[data-beat="line"]').waitFor()
  await shot('camp-line')
  console.log('Compact mode, reduced motion and start line OK')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await at('Play now').click()
  await at('Start drawing').click()
  const board = await page.locator('.board-sheet canvas[data-tool]').boundingBox()
  for (let i = 0; i <= 32; i++) {
    const a = i * Math.PI / 16
    await page.mouse.move(board.x + board.width * (.5 + .3 * Math.cos(a)), board.y + board.height * (.5 + .2 * Math.sin(a)))
    if (!i) await page.mouse.down()
  }
  await page.mouse.up()
  await at('Done').click()
  await page.locator('[data-skin="doodle"]').waitFor()
  assert.doesNotMatch(await page.locator('body').innerText(), /notebook|jobs?|\d/i)
  await shot('camp-solo')
  await page.locator('[data-skin="doodle"][data-beat="walk"]').waitFor({ timeout: 35000 })
  await at('Start race').click({ timeout: 35000 })
  await page.locator('.race canvas').waitFor({ timeout: 45000 })
  await page.locator('.count').waitFor({ state: 'detached', timeout: 45000 })
  assert.equal(posts, 3)
  assert.deepEqual(errors, [])
  console.log('Recorded solo: drawing -> puffed doodle -> controls -> race, no page errors')
} finally {
  await browser?.close()
  await server.close()
}
