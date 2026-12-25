import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  envDir: false, cacheDir: '../agents/lands/.cache', server: { hmr: false, host: '127.0.0.1' },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
  const page = await browser.newPage({
    baseURL: server.resolvedUrls.local[0], viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  // Check the actual PNG entirely in memory without opening a system share sheet.
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      canShare: { value: () => true },
      share: { value: async ({ files }) => {
        const image = await createImageBitmap(files[0])
        const g = document.createElement('canvas').getContext('2d')
        g.drawImage(image, 0, 0)
        window.picture = [image.width, image.height, ...g.getImageData(4, 55, 1, 1).data]
        image.close()
      } },
    })
  })
  const colors = new Set()
  for (const id of ['jungle','candy','desert','mountain']) {
    await page.goto(`camp.html?course=${id}`)
    await page.waitForFunction(() => document.querySelector('.camp canvas')?.height === 844)
    const sky = await page.locator('.camp canvas').first().evaluate(c => [...c.getContext('2d').getImageData(4,55,1,1).data])
    colors.add(sky.join())
    await page.goto(`party.html?scene=riddle&world=${id}`)
    const party = page.locator(`canvas.round-land[data-world="${id}"]`)
    await party.waitFor()
    await page.waitForFunction(() => document.querySelector('.round-land')?.height === 844)
    assert.deepEqual(await party.evaluate(c => [...c.getContext('2d').getImageData(4,55,1,1).data]), sky)
    await page.goto(`stage.html?scene=results&clean&world=${id}`)
    await page.locator(`.showtime[data-world="${id}"] .stage-world canvas`).waitFor()
    await page.waitForFunction(() => +document.querySelector('.stage-world canvas')?.dataset.triangles > 0)
    await page.getByRole('button', { name: 'Share', exact: true }).click()
    await page.waitForFunction(() => window.picture)
    const pixel = await page.evaluate(() => window.picture)
    assert.deepEqual(pixel.slice(0,2), [1200,675])
    const expected = await page.evaluate(async world => {
      const { valley } = await import('/src/camp/valley.js')
      const c = document.createElement('canvas')
      valley(c,1200,675,true,world,1)
      return [...c.getContext('2d').getImageData(4,55,1,1).data]
    }, id)
    assert.deepEqual(pixel.slice(2), expected)
    console.log(`${id}: camp, party, podium, 1200x675 share OK`)
  }
  assert.equal(colors.size, 4)
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
