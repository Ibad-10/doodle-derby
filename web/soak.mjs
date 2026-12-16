import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'

process.env.PLAYWRIGHT_BROWSERS_PATH ??= '0'
const { chromium } = await import('playwright')
const server = await createServer({
  envDir: false,
  cacheDir: 'node_modules/.vite-soak',
  server: { hmr: false },
  define: { 'import.meta.env.VITE_API_URL': '""' },
})
await server.listen()
const browser = await chromium.launch({
  headless: true,
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
})
try {
  const p = await browser.newPage({
    viewport: { width: 960, height: 540 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  const deadline = setTimeout(() => browser.close(), 115000)
  deadline.unref()
  const cdp = await p.context().newCDPSession(p)
  const errors = [],
    late = []
  let started = false
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('request', (req) => {
    if (started && /\.(js|tsx?|glb|hdr|wasm)(\?|$)/.test(req.url())) late.push(req.url())
  })
  const w = JSON.parse(await readFile('public/fixtures/workshop.json', 'utf8'))
  w.events.forEach((e) => (e.t = 0))
  await p.route('**/fixtures/workshop.json', (route) => route.fulfill({ json: w }))
  const courses = JSON.parse(await readFile('public/fixtures/riddles.json', 'utf8'))
  await p.route('**/fixtures/riddles.json', (r) =>
    r.fulfill({ json: courses.filter((c) => c.id === 'lake') }),
  )
  await p.goto(server.resolvedUrls.local[0])
  await p.evaluate(async () => {
    const { Racer } = await import('/src/sim.js')
    window.native = { created: 0, deleted: 0 }
    const reset = Racer.prototype.reset,
      dispose = Racer.prototype.dispose
    Racer.prototype.reset = function () {
      if (!this.counted) {
        window.native.created++
        this.counted = true
      }
      return reset.call(this)
    }
    Racer.prototype.dispose = function () {
      dispose.call(this)
      window.native.deleted++
    }
  })
  const click = (name) =>
    p
      .getByRole('button', { name, exact: true })
      .first()
      .evaluate((b) => b.click())
  await click('Play')
  await click('Start drawing')
  const rows = []
  for (let i = 0; i < 5; i++) {
    await p.locator('.board-sheet canvas[data-tool]').waitFor()
    const rect = await p.locator('.board-sheet canvas[data-tool]').boundingBox()
    await p.mouse.move(rect.x + 30, rect.y + 40)
    await p.mouse.down()
    await p.mouse.move(rect.x + 90, rect.y + 80, { steps: 6 })
    await p.mouse.up()
    await click('Done')
    await click('Race')
    await p.keyboard.down('w')
    await p.locator('.surface').waitFor({ timeout: 60000 })
    if (!i) {
      await p
        .locator('.race canvas')
        .evaluate((c) => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
      await p.getByText(/Your racer and gears are safe/).waitFor()
      await click('Retry race')
      await p.keyboard.up('w')
      await p.keyboard.down('w')
      await p.locator('.surface').waitFor({ timeout: 60000 })
      console.log('Recovered from WebGL loss without retraining')
    }
    started = true
    await p.keyboard.down('Shift')
    await p.locator('.surface').filter({ hasText: /ice/i }).waitFor({ timeout: 180000 })
    await p.keyboard.press('2')
    await p.locator('.results').waitFor({ timeout: 180000 })
    started = false
    await p.keyboard.up('Shift')
    await p.keyboard.up('w')
    console.log(await p.locator('.results h1').textContent())
    await click('Redraw and rematch')
    await p.waitForTimeout(1150)
    await cdp.send('HeapProfiler.collectGarbage')
    if (process.argv.includes('--detached')) {
      await cdp.send('DOM.enable')
      const { detachedNodes } = await cdp.send('DOM.getDetachedDomNodes')
      const counts = {}
      for (const { treeNode: n } of detachedNodes) {
        const k = n.nodeName + ' ' + (n.attributes?.[1] ?? '').slice(0, 35)
        counts[k] = (counts[k] ?? 0) + 1
      }
      console.log(counts)
    }
    const counts = await p.evaluate(() => window.native)
    const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters')
    const heap = Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576)
    rows.push({ heat: i + 1, ...counts, heap, nodes, jsEventListeners })
    console.log(rows.at(-1))
    assert.equal(counts.created, counts.deleted)
    assert.equal(await p.locator('.board-sheet canvas').count(), 2)
    assert.equal(await p.locator('.race canvas,.parade canvas').count(), 0)
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(late, [])
  console.log('5 heats passed; no late race modules or model requests')
} finally {
  await browser.close()
  await server.close()
}
