// node shots.mjs [query ...] : screenshots of the running demo (npx vite --port 5199) into shots/
import { chromium } from 'playwright'
import fs from 'node:fs'

const base = process.env.URL || 'http://localhost:5299/'
const queries = process.argv.slice(2).length ? process.argv.slice(2) : ['']
fs.mkdirSync('shots', { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 })
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()) })
page.on('pageerror', (e) => console.log('pageerror:', e.message))
try {
for (const q of queries) {
  await page.goto(base + (q ? '?' + q : ''))
  await page.waitForFunction(() => window.__t > 0, null, { timeout: 60000 })
  const name = (q || 'race').replace(/[^\w=-]+/g, '_')
  for (const at of (process.env.AT || '2,5').split(',').map(Number)) {
    await page.waitForFunction((t) => window.__t >= t, at, { timeout: 120000 })
    await page.screenshot({ path: `shots/${name}_t${at}.png` })
  }
  console.log(name, JSON.stringify(await page.evaluate(() => ({ report: window.__report, perf: window.__perf }))))
}
} finally {
  await browser.close() // never leave a browser open (shared laptop)
}
