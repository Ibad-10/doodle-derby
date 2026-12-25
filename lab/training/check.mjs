import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from '../../web/node_modules/playwright/index.mjs'
import { serve } from './serve.mjs'

const server = await serve(0)
const origin = `http://127.0.0.1:${server.address().port}/?check&wait=10`
let browser
try {
  browser = await chromium.launch({ args:['--enable-webgl','--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ hasTouch:true })
  const errors = []
  page.on('pageerror',e => { errors.push(e.message); console.error(e.message) })
  page.on('response',r => { if (!r.ok()) errors.push(r.url()) })
  await page.clock.install({ time:new Date('2026-12-25T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-25T00:00:02Z'))
  let triangles = 0, calls = 0
  async function load(suffix = '') {
    await page.goto(origin+suffix)
    await page.waitForSelector('#stage[data-cost]',{ timeout:8000 })
    await page.evaluate(() => document.fonts.ready)
  }
  async function tap(selector) {
    const { x,y,width,height } = await page.locator(selector).boundingBox()
    await page.touchscreen.tap(x+width/2,y+height/2)
  }
  for (const [width,height] of [[390,844],[1280,720]]) {
    await page.setViewportSize({ width,height })
    async function shot(name, ms) {
      await page.clock.fastForward(ms)
      const [count,draws] = (await page.locator('#stage').getAttribute('data-cost')).split(',').map(Number)
      triangles = Math.max(triangles,count)
      calls = Math.max(calls,draws)
      const path = fileURLToPath(new URL(`shots/${width}x${height}-${name}.png`,import.meta.url))
      await page.screenshot({ path })
    }
    await load()
    await shot('01-ink',500)
    await shot('02-hatch',1220)
    await shot('03-flop',1840)
    await shot('04-trot',3700)
    await tap('#action')
    assert.equal(await page.locator('#line').textContent(),'Go, go, go!')
    await shot('05-cheer',560)
    await shot('06-walk',4170)
    await shot('07-start',1220)
    assert.equal(await page.locator('#action').innerText(),'Train again')
    await tap('#action')
    assert.ok(await page.locator('#sketch').isVisible())
    await load('&room')
    await shot('08-room',6980)
    await tap('#guess button:nth-child(2)')
    assert.equal(await page.locator('#guess p').innerText(),'You got it!')
    await page.clock.fastForward(6400)
    assert.ok(await page.locator('#guess').isHidden())
    console.log(`${width}x${height}: 8 shots; cheer, replay, guess and room exit OK`)
  }
  await page.emulateMedia({ reducedMotion:'reduce' })
  await load()
  await page.clock.fastForward(2300)
  const still = await page.screenshot()
  await page.clock.fastForward(1600)
  assert.ok(still.equals(await page.screenshot()),'The reduced-motion pose moved')
  await page.clock.fastForward(6300)
  assert.ok(await page.locator('body.arrived').count())
  assert.deepEqual(errors,[])
  console.log(`Reduced motion OK; no page errors; peak sampled ${triangles} triangles, ${calls} draws`)
  assert.ok(triangles <= 100000 && calls <= 110)
} finally {
  await browser?.close()
  server.close()
}
