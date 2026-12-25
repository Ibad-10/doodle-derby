// A robot player in a real browser: starts the race, steers with a thumb round what the pad warns about, taps, sprints, and waits for the podium.
// Run: node tests/drive.mjs <size> <query> [folder for pictures] [every how many seconds]
//   query 'solo' (or 'solo&course=mountain&seed=3') plays the whole game instead: title, riddle, drawing, training, race, results.
//   size: 390, 844 or 1280 (add r for reduced motion, s for a processor 4 times slower). query: 'course=desert&seed=7'. Example: node tests/drive.mjs 390 "course=desert&shapes" shots 5
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const web = fileURLToPath(new URL('../web/', import.meta.url)), need = createRequire(web + 'package.json')
const { chromium } = need('playwright'), { createServer } = await import(new URL('../web/node_modules/vite/dist/node/index.js', import.meta.url))
const [size = '390', query = 'course=desert', folder, every = '6'] = process.argv.slice(2)
const [width, height] = { 390: [390, 844], 844: [844, 390], 1280: [1280, 720] }[parseInt(size)], phone = width !== 1280, solo = query.startsWith('solo')
const dir = folder && fileURLToPath(new URL(`../agents/race2/${folder}/`, import.meta.url)); if (dir) mkdirSync(dir, { recursive: true })
const server = await createServer({ root: web, envDir: false, cacheDir: web + 'node_modules/.vite-race', logLevel: 'error', server: { hmr: false, host: '127.0.0.1' }, define: { 'import.meta.env.VITE_API_URL': '""' } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone, reducedMotion: /r$/.test(size) ? 'reduce' : 'no-preference' })
  const p = await context.newPage(), errors = [], name = `${size}-${query.replace(/[^\w]+/g, '-')}`
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); else if (/Player body|Race stopped/.test(m.text())) console.log(m.text()) })
  const shot = async (n) => { if (dir) await p.screenshot({ path: `${dir}${name}-${n}.jpg`, type: 'jpeg', quality: 80 }) }
  p.on('dialog', (d) => d.accept())
  await p.goto(`${server.resolvedUrls.local[0]}${solo ? '' : 'race.html'}?${query}&stats`)
  if (solo) {
    const click = (n) => p.getByRole('button', { name: n, exact: true }).first().click({ timeout: 40000 })
    await click('Play now'); await click('Start drawing')
    const board = p.locator('.board-sheet canvas[data-tool]'); await board.waitFor(); const b = await board.boundingBox()
    for (const line of [[[.25, .45], [.7, .45], [.7, .62], [.25, .62], [.25, .45]], [[.32, .62], [.32, .85]], [[.62, .62], [.62, .85]], [[.7, .45], [.82, .3]]]) {
      const at = ([u, v]) => [b.x + b.width * u, b.y + b.height * v]; await p.mouse.move(...at(line[0])); await p.mouse.down(); for (const q of line.slice(1)) await p.mouse.move(...at(q), { steps: 8 }); await p.mouse.up()
    }
    await click('Done') // the training camp walks to the start by itself
  }
  await p.getByRole('button', { name: 'Start race' }).waitFor({ timeout: 90000 })
  await p.locator('.race canvas').waitFor({ timeout: 60000 }).catch(() => {})
  await p.waitForTimeout(2500)
  await shot('card')
  const small = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetWidth && Math.min(b.offsetWidth, b.offsetHeight) < 44).map((b) => b.innerText || b.ariaLabel))
  assert.deepEqual(small, [], 'small buttons')
  await p.getByRole('button', { name: 'Start race' }).click()
  // Frames are timed inside the page, so the robot's own waits do not count.
  await p.evaluate(() => {
    const seen = (window.seen = { ms: [], triangles: 0, calls: 0, rungs: new Set(), places: new Set(), slip: 0, cost: [], reach: new Set() }); let last = performance.now()
    requestAnimationFrame(function look(now) {
      seen.ms.push(now - last); last = now
      const [triangles, calls, , rung] = (document.querySelector('.race canvas')?.dataset.frame ?? '0,0,0,0').split(',').map(Number)
      if (window.heat?.clock > 0 && !heat.result) { seen.cost.push(window.cost); seen.reach.add(String(heat.race.reach)); seen.slip = Math.max(seen.slip, heat.clock - heat.race.time) }
      seen.triangles = Math.max(seen.triangles, triangles); seen.calls = Math.max(seen.calls, calls); if (triangles) seen.rungs.add(rung)
      requestAnimationFrame(look)
    })
  })
  const cdp = await context.newCDPSession(p)
  if (/s$/.test(size)) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await p.waitForTimeout(700); await shot('swing')
  const touches = new Map(), begun = Date.now()
  const touch = async (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...touches].map(([id, [x, y]]) => ({ id, x, y })) })
  const centre = async (sel) => { const b = await p.locator(sel).boundingBox({ timeout: 500 }).catch(() => null); return b && [b.x + b.width / 2, b.y + b.height / 2] }
  await p.locator('.thumbs').waitFor()
  if (!phone) await p.keyboard.down('ArrowUp')
  if (phone) { // two thumbs that are too small a target would fail here
    const least = await p.evaluate(() => Math.min(...['.hop', '.boost'].flatMap((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.width, b.height] })))
    assert(least >= 64, `keys are ${least} px`)
  }
  let steering = 0, sprinting = false, next = 0, n = 0, ways = 0, taps = 0, jumps = 0, over = ''
  const home = [width * 0.22, height * 0.8]
  while (Date.now() - begun < 150000) {
    const now = await p.evaluate(() => {
      const free = [...document.querySelectorAll('.steering b')].findIndex((b) => b.classList.contains('free')), end = document.querySelector('[data-result],.showtime h1')
      return { way: free < 0 ? 0 : free ? 1 : -1, tap: !!document.querySelector('.boost.now'), energy: parseFloat(document.querySelector('.boost em i')?.style.width) || 0, throwing: !!document.querySelector('.throw:enabled'), end: end && (end.dataset.result ?? end.innerText), away: !!document.querySelector('.thumbs.away') }
    })
    if (now.end) { over = now.end; break }
    const t = (Date.now() - begun) / 1000
    if (!now.away && t > 2) {
      if (now.way !== steering) {
        if (now.way) ways++
        if (phone) {
          if (!steering) { touches.set(1, home); await touch('touchStart') }
          if (now.way) { touches.set(1, [home[0] + 44 * now.way, home[1]]); await touch('touchMove') } else { touches.delete(1); await touch('touchEnd') }
        } else for (const [key, way] of [['ArrowLeft', -1], ['ArrowRight', 1]]) await p.keyboard[now.way === way ? 'down' : 'up'](key)
        steering = now.way
      }
      const want = now.tap || (sprinting ? now.energy > 12 : now.energy > 95)
      if (want !== sprinting) {
        if (now.tap) taps++
        if (phone) { const at = await centre('.boost'); if (at) { if (want) { touches.set(2, at); await touch('touchStart') } else { touches.delete(2); await touch('touchEnd') } } } else await p.keyboard[want ? 'down' : 'up']('ShiftLeft')
        sprinting = want
      }
      if (now.throwing && Math.random() < 0.06) phone ? await p.locator('.throw').dispatchEvent('click') : await p.keyboard.press('f')
      if (Math.random() < 0.03 && now.energy > 60) { jumps++; if (phone) { const at = await centre('.hop'); if (at) { touches.set(3, at); await touch('touchStart'); touches.delete(3); await touch('touchEnd') } } else await p.keyboard.press('Space') }
    }
    if (dir && t > next) { next = t + +every; await shot(String(n++).padStart(2, '0')) }
    await p.waitForTimeout(60)
  }
  assert(over, 'the race never ended')
  const seen = await p.evaluate(() => ({ ...window.seen, rungs: [...window.seen.rungs], reach: [...window.seen.reach] }))
  await p.waitForTimeout(3600); await shot('podium')
  const f = over.startsWith('{') ? JSON.parse(over) : null, ms = seen.ms.slice(60).sort((a, b) => a - b), at = (q, list = ms) => list[Math.floor(list.length * q)].toFixed(1), cost = seen.cost.sort((a, b) => a - b)
  assert.deepEqual(errors, []); assert(!f?.dnf && !/out of time|DNF/i.test(over), 'out of time')
  console.log('ok', name, `${f ? `place ${f.place} in ${f.time.toFixed(1)} s, falls ${f.falls}` : `results: ${over.replace(/\s+/g, ' ')}`}; steered ${ways}, boost taps ${taps}, jumps ${jumps}; frame middle ${at(0.5)} p95 ${at(0.95)} worst ${at(0.999)} ms; race code mean ${(cost.reduce((a, b) => a + b, 0) / cost.length).toFixed(1)} p95 ${at(0.95, cost)} ms, clock behind by at most ${(seen.slip * 1000).toFixed(0)} ms; most ${seen.triangles} triangles, ${seen.calls} draws; quality ${seen.rungs.join('>')}, full physics within ${seen.reach.join('>')} m`)
} catch (e) { console.log('FAIL', size, query, e.message); process.exitCode = 1 } finally { await browser?.close(); await server.close() }
