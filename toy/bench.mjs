// node bench.mjs : build times and per-frame update cost for all ten doodles, in one short headless run
import { chromium } from 'playwright'

const base = process.env.URL || 'http://localhost:5311/'
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => console.log('pageerror:', e.message))
  await page.goto(base + '?bench=1&view=game')
  await page.waitForFunction(() => window.__ready && window.__t > 1 && window.__perf, null, { timeout: 100000 })
  const { report, perf } = await page.evaluate(() => ({ report: window.__report, perf: window.__perf }))
  for (const r of report) {
    const b = (r.bench || []).map((x) => x[0]).sort((p, q) => p - q), rd = (r.bench || []).map((x) => x[1]).sort((p, q) => p - q)
    console.log(`${r.name.padEnd(9)} ${String(r.mode).padEnd(7)} tris ${r.triangles}  first ${r.ms} ms  median ${b[b.length >> 1]} ms (reading ${rd[rd.length >> 1]})  max ${b[b.length - 1]}  update ${perf[r.name]} ms/frame`)
  }
} finally {
  await browser.close()
}
