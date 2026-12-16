// node tools/sheet.mjs <glb url> ... : four-view close-up sheets into shots/sheet_<name>.png (one GPU browser, Vite on 5299)
import { chromium } from 'playwright'
import fs from 'node:fs'

fs.mkdirSync('shots', { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => console.log('pageerror:', e.message))
  for (const u of process.argv.slice(2)) {
    await page.goto('http://localhost:5299/viewer.html?glb=' + encodeURIComponent(u) + (process.env.FWD ? '&fwd=' + process.env.FWD : ''))
    await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
    const name = u.split('/').slice(-2).join('_').replace('.glb', '') + (process.env.FWD ? '_fwd' : '')
    await page.screenshot({ path: `shots/sheet_${name}.png` })
    console.log('sheet', name)
  }
} finally {
  await browser.close()
}
