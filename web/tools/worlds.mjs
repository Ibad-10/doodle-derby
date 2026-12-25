import { mkdir, readdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import { build, createServer } from 'vite'
import { COURSES, road } from '../src/course/course.js'

// Run in web/. Keep the shots out of the game download.
const folder = process.env.WORLDS_PHOTOS || 'tools/photos'
await mkdir(folder, { recursive: true })
const scene = 'src/course/scene/'
const source = Buffer.concat(await Promise.all((await readdir(scene)).map(f => readFile(scene + f))))
const config = { envDir: false, cacheDir: 'tools/worlds-cache/node_modules/.vite', logLevel: 'error' }
const bundle = await build({ ...config, build: {
  write: false, lib: { entry: scene + 'index.tsx', formats: ['es'] },
  rolldownOptions: { external: ['three', 'react', 'react/jsx-runtime', '@react-three/fiber'] },
} })
const bytes = Buffer.from([bundle].flat().flatMap(b => b.output.map(o => o.code)).join(''))
console.log(`Both worlds: ${source.length} source bytes, ${bytes.length} built, ${gzipSync(bytes).length} gzip`)
assert.ok(bytes.length > 0 && bytes.length < 1500000)
const server = await createServer({ ...config, server: { hmr: false, host: '127.0.0.1' } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
  const errors = []
  function fail(message) { errors.push(message); console.error(message.slice(0, 500)) }
  page.on('pageerror', e => fail(e.message))
  page.on('request', req => {
    if (req.url().includes('/assets/worlds/')) fail(`Uncounted world download: ${req.url()}`)
  })
  page.on('console', m => { if (m.type() === 'error') fail(m.text()) })
  await page.goto(server.resolvedUrls.local[0] + 'worlds.html')
  await page.waitForSelector('canvas[data-frame]', { timeout: 20000 })
  const totals = []
  const quality = page.getByLabel('Quality')
  await quality.selectOption('high')
  for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    for (const course of Object.values(COURSES)) {
      const { id } = course, { length } = road(course)
      await page.getByLabel('Course', { exact: true }).selectOption(id)
      const frames = []
      async function step(s) {
        const metrics = await page.evaluate(async s => {
          const range = document.querySelector('input')
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(range, s)
          range.dispatchEvent(new Event('input', { bubbles: true }))
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
          if (document.querySelector('span').textContent !== `${s} m`) throw Error('Wrong position')
          return document.querySelector('canvas').dataset.frame.split(',').map(Number)
        }, s)
        frames.push(metrics)
      }
      const shot = name => page.screenshot({ path: `${folder}/${id}-${width}-${name}.jpg`, quality: 94 })
      await step(id === 'desert' ? 63 : 33)
      await shot('tour')
      if (width === 844) {
        await page.mouse.move(400, 190)
        await page.mouse.down()
        await page.mouse.move(490, 207, { steps: 4 })
        await page.mouse.up()
        await page.getByText('Reset', { exact: true }).click()
        for (const q of ['low', 'medium', 'auto', 'high']) {
          await quality.selectOption(q)
          await step(30)
        }
      } else {
        const hide = await page.addStyleTag({ content: 'nav,header {visibility:hidden}' })
        for (let s = 0; s < length; s++) {
          await step(s)
          if (s % 10 === 0) await shot(s)
        }
        await step(length)
        await shot(length)
        await hide.evaluate(el => el.remove())
      }
      const triangles = Math.max(...frames.map(f => f[0])), calls = Math.max(...frames.map(f => f[1]))
      console.log(`${id} ${width}x${height}: ${frames.length} samples, max ${triangles} triangles / ${calls} draws`)
      totals.push({ triangles, calls })
    }
  }
  for (const id of Object.keys(COURSES)) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByLabel('Course', { exact: true }).selectOption(id)
    await page.getByText('+10', { exact: true }).click()
    await page.getByText('-10', { exact: true }).click()
    await page.getByText('Ride', { exact: true }).click()
    await page.waitForFunction(() => Number(document.querySelector('input').value) > 1)
    const timing = await page.evaluate(async () => {
      const times = []
      let last = await new Promise(requestAnimationFrame)
      for (let i = 0; i < 120; i++) {
        const now = await new Promise(requestAnimationFrame)
        times.push(now - last)
        last = now
      }
      times.sort((a, b) => a - b)
      return [times[60], times[108]].map(x => x.toFixed(1))
    })
    await page.getByText('Stop', { exact: true }).click()
    console.log(`${id} portrait ride: median ${timing[0]} ms, p90 ${timing[1]} ms`)
  }
  assert.deepEqual(errors, [])
  assert.ok(totals.every(t => t.triangles > 0 && t.triangles <= 45000 && t.calls <= 55), 'world budget')
} finally {
  await browser?.close()
  await server.close()
}
