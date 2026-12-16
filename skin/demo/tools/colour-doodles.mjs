// Coloured, cut-out test doodles (transparent background, like the game sends from the next deploy) -> ../test-colour.json
import fs from 'node:fs'
import { chromium } from 'playwright'

const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage()
  const pngs = await page.evaluate(() => {
    const mk = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.lineCap = g.lineJoin = 'round'; draw(g); return c.toDataURL('image/png') }
    const blob = (g, x, y, rx, ry, fill, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 6; g.strokeStyle = '#2b2b2b'; g.stroke() }
    const line = (g, pts, w, col) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineWidth = w; g.strokeStyle = col; g.stroke() }
    const reindeer = mk((g) => { // a wobbly child's reindeer facing right
      for (const x of [175, 215, 300, 340]) line(g, [[x, 300], [x + 4, 395]], 18, '#3a2a1e') // four dark legs
      blob(g, 255, 260, 115, 62, '#e8842c') // orange body
      line(g, [[345, 235], [372, 175]], 30, '#e8842c') // neck
      blob(g, 392, 160, 42, 32, '#e8842c', -0.3) // head
      line(g, [[380, 132], [365, 85], [345, 70]], 8, '#6b4a2e'); line(g, [[366, 95], [390, 72]], 8, '#6b4a2e') // antlers
      line(g, [[405, 130], [425, 82], [445, 70]], 8, '#6b4a2e'); line(g, [[424, 92], [405, 74]], 8, '#6b4a2e')
      for (const [x, y] of [[215, 245], [270, 270], [300, 232], [240, 285]]) { g.beginPath(); g.arc(x, y, 12, 0, 7); g.fillStyle = '#3a7bd5'; g.fill() } // blue marks
      g.beginPath(); g.arc(408, 152, 5, 0, 7); g.fillStyle = '#111'; g.fill() // eye
      line(g, [[140, 245], [118, 228]], 12, '#e8842c') // tail
    })
    const snowman = mk((g) => {
      blob(g, 256, 340, 105, 95, '#f6f6f6'); blob(g, 256, 190, 70, 64, '#f6f6f6')
      line(g, [[300, 188], [345, 196]], 12, '#e0622b') // carrot
      for (const [x, y] of [[280, 172], [256, 300], [256, 340]]) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = '#222'; g.fill() }
    })
    return { reindeer, snowman }
  })
  const out = [
    { id: 'test-reindeer', name: 'reindeer', guess: 'orange reindeer with antlers, four dark legs and blue marks on its body, standing in the snow under the stars',
      doodle: pngs.reindeer, colors: ['#e8842c', '#3a2a1e', '#3a7bd5'], plan: { name: 'reindeer', legs: 4 } },
    { id: 'test-snowman-pale', name: 'snowman', guess: 'a snowman with a carrot nose', doodle: pngs.snowman, colors: ['#f6f6f6', '#e0622b'], plan: { name: 'snowman', legs: 0 } },
  ]
  fs.writeFileSync('../test-colour.json', JSON.stringify(out))
  for (const o of out) fs.writeFileSync(`../${o.id}_doodle.png`, Buffer.from(o.doodle.split(',')[1], 'base64'))
  console.log('ok', out.map((o) => o.id).join(' '))
} finally {
  await browser.close()
}
