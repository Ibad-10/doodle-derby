// Builds test doodles from the Quick, Draw! dataset (Google Creative Lab, CC BY 4.0,
// https://github.com/googlecreativelab/quickdraw-dataset) in the rivals-lake.json shape, for `modal run app.py --rivals`.
import fs from 'node:fs'
import { chromium } from 'playwright'

const cases = [
  { cat: 'car', plan: { name: 'car', legs: 4 }, colors: ['#d23c3c', '#2f3b4c'] }, // legs 4 on purpose: wheels must win
  { cat: 'snowman', plan: { name: 'snowman', legs: 0 }, colors: ['#f4f4f4', '#e0622b'] },
  { cat: 'bicycle', plan: { name: 'bicycle', legs: 2 }, colors: ['#3a7bd5', '#222222'] },
  { cat: 'horse', plan: { name: 'horse', legs: 4 }, colors: ['#8a5a24', '#2b1d10'] },
  { cat: 'fish', plan: { name: 'fish', legs: 0 }, colors: ['#f2a43a', '#3a7bd5'] },
]
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage()
const out = []
for (const c of cases) {
  const url = `https://storage.googleapis.com/quickdraw_dataset/full/simplified/${c.cat}.ndjson`
  const txt = await (await fetch(url, { headers: { Range: 'bytes=0-400000' } })).text()
  const rows = txt.split('\n').slice(0, -1).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter((r) => r?.recognized)
  const d = rows[7]
  const png = await page.evaluate((strokes) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512)
    g.strokeStyle = '#111'; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'
    for (const [xs, ys] of strokes) { g.beginPath(); xs.forEach((x, i) => (i ? g.lineTo : g.moveTo).call(g, 1.7 * x + 40, 1.7 * ys[i] + 40)); g.stroke() }
    return cv.toDataURL('image/png')
  }, d.drawing)
  fs.writeFileSync(`../out_objects_doodle_${c.cat}.png`, Buffer.from(png.split(',')[1], 'base64'))
  out.push({ id: `test-${c.cat}`, name: c.cat, guess: c.cat, doodle: png, quickdraw_key: d.key_id, colors: c.colors, plan: c.plan })
  console.log(c.cat, d.key_id, d.countrycode)
}
fs.writeFileSync('../test-objects.json', JSON.stringify(out))
await browser.close()
