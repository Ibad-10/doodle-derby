// node tools/shrink-local.mjs <public path of glb> <out file> : runs shrink.html in one GPU browser (Vite must be running)
import fs from 'node:fs'
import { chromium } from 'playwright'

const [src, out, filter = 'none'] = process.argv.slice(2)
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } })
  page.on('pageerror', (e) => console.log('pageerror:', e.message))
  page.on('console', (m) => console.log('console:', m.type(), m.text().slice(0, 200)))
  page.on('requestfailed', (q) => console.log('failed:', q.url()))
  await page.goto('http://localhost:5299/shrink.html')
  await page.waitForFunction(() => window.ready, null, { timeout: 40000 })
  const r = await page.evaluate(([u, f]) => window.shrink(u, 6000, 512, f), [src, filter])
  fs.writeFileSync(out, Buffer.from(r.b64, 'base64'))
  console.log(`${src}: ${r.inFaces} -> ${r.outFaces} faces in ${r.ms} ms, ${Math.round(fs.statSync(out).size / 1024)} KB`)
} finally {
  await browser.close()
}
