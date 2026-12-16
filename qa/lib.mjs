// Shared Playwright helpers for QA rounds. Headless only. All backend calls are mocked.
import { readFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
process.env.PLAYWRIGHT_BROWSERS_PATH = '0'
const { chromium, devices } = await import('../web/node_modules/playwright/index.mjs')
export { devices }
import { doodles } from './doodles.mjs'
export { doodles }
export const URL_ = process.env.QA_URL ?? 'http://localhost:4290'
export const API = 'https://ibad-10--doodle-derby-web.us-east.modal.run'
const fx = (f) => readFile(new URL(`../web/public/fixtures/${f}`, import.meta.url), 'utf8').then(JSON.parse)
export const fixtures = {
  riddles: await fx('riddles.json'),
  workshop: await fx('workshop.json'),
  lake: await fx('rivals-lake.json'),
  ridge: await fx('rivals-ridge.json'),
}
export const shots = new URL('./shots/', import.meta.url)
await mkdir(shots, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export { sleep }

export async function launch() {
  return chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })
}

/** mode: ok | slow | 429 | 503 | hang | none. riddle: 0 lake, 1 ridge */
export async function mockApi(ctx, { mode = 'ok', riddle = 0, log = [], workshop = fixtures.workshop } = {}) {
  let t0 = Date.now()
  let polls = 0
  await ctx.route(API + '/**', async (route) => {
    const req = route.request()
    const u = new URL(req.url())
    log.push(`${req.method()} ${u.pathname}${u.search}`)
    const p0 = u.pathname
    const key = p0 === '/riddle' ? 'riddle' : p0 === '/creatures' ? 'create' : p0.startsWith('/creatures/') ? 'poll' : p0.slice(1)
    const [only, fail] = mode.includes(':') ? mode.split(':') : [null, null]
    if (only === key) {
      if (fail === 'none') return route.abort('connectionrefused')
      if (fail === 'hang') return
      if (fail === 'slow') await sleep(4500)
      else if (fail === 'bad') return route.fulfill({ json: { nonsense: true } })
      else return route.fulfill({ status: Number(fail), body: 'err' })
    }
    if (mode === 'none') return route.abort('connectionrefused')
    if (mode === 'hang') return // never answer
    if (mode === '429') return route.fulfill({ status: 429, body: 'slow down' })
    if (mode === '503') return route.fulfill({ status: 503, body: 'unavailable' })
    if (mode === 'slow') await sleep(4500)
    const p = u.pathname
    if (p === '/riddle') return route.fulfill({ json: fixtures.riddles[riddle] })
    if (p === '/creatures' && req.method() === 'POST') {
      t0 = Date.now()
      return route.fulfill({ json: { id: 'qa1' } })
    }
    if (p.startsWith('/creatures/')) {
      polls++
      const after = Number(u.searchParams.get('after') ?? -1)
      const el = (Date.now() - t0) / 1000
      const ev = workshop.events.filter((e) => e.i > after && e.t * 0.5 <= el)
      const done = ev.length && ev.at(-1).i === workshop.events.at(-1).i
      const cr = riddle ? fixtures.ridge[0] : workshop.creature
      return route.fulfill({ json: { events: ev, done: !!done, creature: done ? { ...cr, cpu: false } : null } })
    }
    if (p === '/rivals') return route.fulfill({ json: (riddle ? fixtures.ridge : fixtures.lake).slice(0, 3) })
    if (p === '/debrief') return route.fulfill({ json: { why: ['QA why line one.', 'QA why line two.'], tip: 'QA tip.', roast: 'QA roast.' } })
    if (p === '/speak') return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ status: 404, body: 'unmocked' })
  })
  return { log, polls: () => polls }
}

export async function page(browser, opts = {}) {
  const { viewport = { width: 960, height: 540 }, mode = 'ok', riddle = 0, device, reduced, workshop } = opts
  const ctx = await browser.newContext(device ? { ...device } : { viewport, reducedMotion: reduced ? 'reduce' : 'no-preference' })
  const log = []
  // Safety net: never reach any other Modal host from a test.
  await ctx.route(/modal\.run/, (route) => (route.request().url().startsWith(API) ? route.fallback() : route.abort()))
  await mockApi(ctx, { mode, riddle, log, workshop })
  const p = await ctx.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  p.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()))
  await p.goto(URL_)
  return { p, ctx, log, errors }
}

export const shot = (p, name) => p.screenshot({ path: fileURLToPath(new URL(name + '.png', shots)) })
export const btn = (p, name) => p.getByRole('button', { name, exact: true })

const sizeBtn = async (p, thick) => ((await p.getByRole('button', { name: 'Thick' }).count()) ? p.getByRole('button', { name: thick ? 'Thick' : 'Thin' }) : p.getByRole('button', { name: thick ? 'Size 4' : 'Size 2', exact: true }))
export async function draw(p, kind = 'normal') {
  const c = p.locator('.board-sheet canvas, .sheet canvas').last()
  await c.waitFor()
  const b = await c.boundingBox()
  const at = (x, y) => [b.x + x * b.width, b.y + y * b.height]
  async function line(pts) {
    await p.mouse.move(...at(...pts[0]))
    await p.mouse.down()
    for (const pt of pts.slice(1)) await p.mouse.move(...at(...pt), { steps: 4 })
    await p.mouse.up()
  }
  if (kind === 'empty') return
  if (doodles[kind]) {
    let cur = '', thick = false
    for (const s of doodles[kind]) {
      if (s.c !== cur) await p.getByRole('button', { name: (cur = s.c), exact: true }).click()
      if (!!s.t !== thick) await (await sizeBtn(p, (thick = !!s.t))).click()
      await line(s.p)
    }
    return
  }
  // body
  const body = []
  for (let a = 0; a <= 6.4; a += 0.3) body.push([0.5 + 0.25 * Math.cos(a), 0.45 + 0.12 * Math.sin(a)])
  await line(body)
  for (const x of [0.32, 0.42, 0.58, 0.68]) await line([[x, 0.55], [x, 0.8]])
  await p.getByRole('button', { name: 'Red', exact: true }).click()
  await line([[0.75, 0.4], [0.85, 0.3], [0.8, 0.25]])
}

/** Title -> riddle -> draw -> workshop. Returns when Race button visible. */
export async function toWorkshop(p, kind = 'normal') {
  await btn(p, 'Play').click()
  await btn(p, 'Start drawing').click({ timeout: 15000 })
  await draw(p, kind)
  await btn(p, 'Done').click()
}

export async function toRace(p, kind) {
  await toWorkshop(p, kind)
  await p.getByRole('button', { name: 'Race', exact: true }).click({ timeout: 90000 })
  await startRace(p)
}
export async function startRace(p) {
  const s = btn(p, 'Start race')
  await Promise.race([s.waitFor({ timeout: 8000 }).then(() => s.click()), p.locator('.gears button').first().waitFor({ timeout: 20000 })]).catch(() => {})
}

/** Drive: hold W, match gear to surface. Returns when results appear or timeout. */
export async function drive(p, { timeout = 90000, gearMatch = true, throttle = true, jumpEvery = 0 } = {}) {
  await p.locator('.gears button').first().waitFor({ timeout: 20000 })
  if (throttle) await p.keyboard.down('KeyW')
  const start = Date.now()
  let n = 0
  while (Date.now() - start < timeout) {
    if (await p.locator('.results').count()) break
    if (gearMatch) {
      const surface = await p.locator('.surface').textContent({ timeout: 1000 }).catch(() => '')
      const chips = await p.locator('.gears button').allTextContents().catch(() => [])
      const i = chips.findIndex((c) => c.includes(`(${surface})`))
      if (i >= 0) await p.keyboard.press(`Digit${i + 1}`)
    }
    if (jumpEvery && ++n % jumpEvery === 0) await p.keyboard.press('Space')
    await sleep(400)
  }
  if (throttle) await p.keyboard.up('KeyW')
  return (await p.locator('.results').count()) > 0
}
