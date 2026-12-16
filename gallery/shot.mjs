// node shot.mjs [query] [name] [w] [h] [action]: one headless GPU browser, closed when done.
import { chromium } from '../web/node_modules/playwright/index.mjs'
const [query = '', name = 'shelf', w = '960', h = '540', action = ''] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, reducedMotion: process.env.REDUCED ? 'reduce' : 'no-preference' })
  const logs = []
  page.on('console', (m) => logs.push(m.type() + ': ' + m.text()))
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message))
  await page.goto('http://localhost:5199/' + query)
  await page.waitForSelector('.g-slot', { timeout: 20000 })
  await page.waitForFunction(() => document.querySelectorAll('.g-clay-wait').length === 0, null, { timeout: 30000 }).catch(() => logs.push('stills still waiting'))
  await page.waitForTimeout(600)
  if (action.startsWith('open')) {
    await page.locator('.g-card').nth(+(action.slice(4) || 0)).click()
    await page.waitForTimeout(2500)
  }
  await page.screenshot({ path: `shots/${name}.png` })
  console.log(logs.filter((l) => !l.includes('[vite]')).join('\n'))
} finally {
  await browser.close()
}
