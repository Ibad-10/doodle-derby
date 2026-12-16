// node tools/rotate-local.mjs <name>=<angleDeg> ... : bakes facing into public/check/<name>.glb -> ../rivals_facing/<name>.glb
import fs from 'node:fs'
import { chromium } from 'playwright'

fs.mkdirSync('../rivals_facing', { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } })
  page.on('pageerror', (e) => console.log('pageerror:', e.message))
  await page.goto('http://localhost:5299/shrink.html')
  await page.waitForFunction(() => window.ready, null, { timeout: 90000 })
  for (const spec of process.argv.slice(2)) {
    const [name, a] = spec.split('=')
    const r = await page.evaluate(([u, ang]) => window.rotate(u, ang), [`check/${name}.glb`, Number(a)])
    fs.writeFileSync(`../rivals_facing/${name}.glb`, Buffer.from(r.b64, 'base64'))
    console.log(name, a, r.outFaces, 'faces', Math.round(fs.statSync(`../rivals_facing/${name}.glb`).size / 1024), 'KB')
  }
} finally {
  await browser.close()
}
