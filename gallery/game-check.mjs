// End to end in the real game on fixtures: title -> My creatures -> card -> Race again -> race. One GPU browser.
import { chromium } from '../web/node_modules/playwright/index.mjs'
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const ok = (cond, msg) => console.log((cond ? 'PASS ' : 'FAIL ') + msg)
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const errors = [], requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => !r.url().startsWith('http://localhost') && !/^(data|blob):/.test(r.url()) && requests.push(r.url()))
  await page.goto('http://localhost:5198/')
  await page.waitForSelector('.shelf-button', { timeout: 30000 })
  await page.evaluate(async () => {
    const store = await import('/src/gallery-store.ts')
    const [c] = await (await fetch('/fixtures/rivals-ridge.json')).json()
    await store.saveCreature({ ...c, id: 'check-1', name: 'Shelf Tester', cpu: false, roasts: ['A test of patience.'] }, { riddle: 'ridge', guess: 'camel' })
    await store.addResult('check-1', { track: 'ridge', time: 31.5, place: 2 })
  })
  await page.click('.shelf-button')
  await page.waitForSelector('.g-slot', { timeout: 20000 })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: 'shots/game-shelf.png' })
  ok((await page.locator('.g-slot').count()) === 1, 'saved creature on the shelf inside the game')
  await page.locator('.g-card').first().click()
  await page.waitForSelector('.g-race')
  ok(/snow, sand, then ice/.test(await page.locator('.g-race').textContent()), 'Race again names the trained track')
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'shots/game-view.png' })
  await page.locator('.g-race').click()
  await page.waitForSelector('.page-race', { timeout: 30000 })
  ok(!(await page.locator('.gallery-room').count()), 'gallery closes and the race starts')
  await page.waitForTimeout(4000)
  await page.screenshot({ path: 'shots/game-race.png' })
  ok(!errors.length, 'no page errors ' + errors.join(' | '))
  ok(!requests.length, 'no outside requests ' + requests.slice(0, 3).join(' '))
} finally {
  await browser.close()
}
