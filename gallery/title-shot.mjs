// Landing page screenshot on the fixtures-only game server (5198). One GPU browser.
import { chromium } from '../web/node_modules/playwright/index.mjs'
const [wait = '3000', name = 'title'] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://localhost:5198/')
  await page.waitForSelector('.parade canvas', { timeout: 30000 })
  await page.waitForTimeout(+wait)
  await page.screenshot({ path: `shots/${name}.png` })
  console.log(errors.join('\n') || 'no page errors')
} finally {
  await browser.close()
}
