// node shots.mjs [query ...] : headless screenshots of the running demo (npx vite) into shots/
// env: URL (default http://localhost:5311/), AT (sim seconds, default "0.05,2"), SIZE (default 960x540), TAG (file prefix)
import { chromium } from 'playwright'
import fs from 'node:fs'

const base = process.env.URL || 'http://localhost:5311/'
const queries = process.argv.slice(2).length ? process.argv.slice(2) : ['']
const [width, height] = (process.env.SIZE || '960x540').split('x').map(Number)
fs.mkdirSync('shots', { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width, height } })
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console:', m.text()) })
page.on('pageerror', (e) => console.log('pageerror:', e.message))
for (const q of queries) {
  await page.goto(base + (q ? '?' + q : ''))
  await page.waitForFunction(() => window.__ready, null, { timeout: 90000 })
  const name = (process.env.TAG || '') + (q || 'all').replace(/[^\w=,-]+/g, '_')
  for (const at of (process.env.AT || '0.05,2').split(',').map(Number)) {
    await page.waitForFunction((t) => window.__t >= t, at, { timeout: 180000 })
    await page.screenshot({ path: `shots/${name}_t${at}.png` })
  }
  console.log(name, JSON.stringify(await page.evaluate(() => ({ report: window.__report, perf: window.__perf }))))
}
await browser.close()
