// node robust.mjs : makeDoodleSkin must never throw. Feeds it broken and odd inputs in one short headless run.
import { chromium } from 'playwright'

const base = process.env.URL || 'http://localhost:5311/'
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => console.log('pageerror:', e.message))
  await page.goto(base + '?only=camel')
  await page.waitForFunction(() => window.__ready, null, { timeout: 60000 })
  const rows = await page.evaluate(async () => {
    const make = window.__make, racer = window.__racer
    const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g); return c.toDataURL() }
    const ring = (g, bg) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 9999, 9999) } g.strokeStyle = '#df3c39'; g.lineWidth = 9; g.beginPath(); g.arc(g.canvas.width / 2, g.canvas.height / 2, g.canvas.width / 4, 0, 7); g.stroke() }
    const cases = {
      'empty string': () => make('', {}, racer),
      'null url': () => make(null, {}, racer),
      'not an image': () => make('data:image/png;base64,AAAA', {}, racer),
      'text url': () => make('hello', {}, racer),
      'blank white page': () => make(paint(512, 512, (g) => { g.fillStyle = 'white'; g.fillRect(0, 0, 512, 512) }), {}, racer),
      'blank transparent page': () => make(paint(512, 512, () => {}), {}, racer),
      'solid black page': () => make(paint(512, 512, (g) => { g.fillStyle = 'black'; g.fillRect(0, 0, 512, 512) }), {}, racer),
      'one dot': () => make(paint(512, 512, (g) => { g.fillStyle = 'white'; g.fillRect(0, 0, 512, 512); g.fillStyle = 'red'; g.fillRect(200, 200, 3, 3) }), {}, racer),
      '1x1 image': () => make(paint(1, 1, (g) => { g.fillStyle = 'red'; g.fillRect(0, 0, 1, 1) }), {}, racer),
      'ring on white': () => make(paint(512, 512, (g) => ring(g, 'white')), {}, racer),
      'ring on transparent': () => make(paint(512, 512, (g) => ring(g, null)), {}, racer),
      'ring on dark paper': () => make(paint(512, 512, (g) => ring(g, '#223')), {}, racer),
      'ring 2048 px': () => make(paint(2048, 2048, (g) => ring(g, 'white')), {}, racer),
      'ring 64 px': () => make(paint(64, 64, (g) => ring(g, 'white')), {}, racer),
      'wide 800x200': () => make(paint(800, 200, (g) => ring(g, 'white')), {}, racer),
      'ink to the page edge': () => make(paint(512, 512, (g) => { g.fillStyle = 'white'; g.fillRect(0, 0, 512, 512); g.strokeStyle = 'blue'; g.lineWidth = 12; g.strokeRect(0, 0, 512, 512) }), {}, racer),
      'null plan': () => make(paint(512, 512, (g) => ring(g, 'white')), null, racer),
      'bad colours': () => make(paint(512, 512, (g) => ring(g, 'white')), {}, racer, ['nonsense', 42, null]),
      'null racer': () => make(paint(512, 512, (g) => ring(g, 'white')), {}, null),
      'empty racer': () => make(paint(512, 512, (g) => ring(g, 'white')), {}, {}),
      'broken racer': () => make(paint(512, 512, (g) => ring(g, 'white')), {}, { model: {}, data: {}, meta: {} }),
    }
    const out = []
    for (const [name, run] of Object.entries(cases)) {
      const t = performance.now()
      try {
        const skin = await run()
        let after = 'n/a'
        if (skin) { try { skin.update(); skin.update(); skin.dispose(); skin.dispose(); skin.update(); after = 'update/dispose ok' } catch (e) { after = 'THREW after build: ' + e.message } }
        out.push([name, skin ? 'skin (' + skin.report.mode + ')' : 'null', after, Math.round(performance.now() - t)])
      } catch (e) { out.push([name, 'THREW: ' + e.message, '', 0]) }
    }
    return out
  })
  let bad = 0
  for (const [name, result, after, ms] of rows) { if (/THREW/.test(result + after)) bad++; console.log(`${name.padEnd(24)} ${result.padEnd(16)} ${after.padEnd(20)} ${ms} ms`) }
  console.log(bad ? `FAILED: ${bad} case(s) threw` : `ok: ${rows.length} cases, none threw`)
} finally {
  await browser.close()
}
