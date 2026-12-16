// node board-doodles.mjs : draws two pictures with the drawing board's own tools (shapes, pen, fill bucket) in a
// headless browser and saves what the board exports to doodles/board-*.png, as test doodles for the toy (?set=e).
import { chromium } from 'playwright'
import fs from 'node:fs'

const base = (process.env.URL || 'http://localhost:5311/') + 'board/'
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.log('pageerror:', e.message))
  const start = async () => {
    await page.goto(base)
    await page.waitForSelector('.board-sheet canvas')
    const box = await page.locator('.board-sheet canvas').first().boundingBox()
    const P = (x, y) => [box.x + (x * box.width) / 512, box.y + (y * box.height) / 512]
    return {
      drag: async (...pts) => { await page.mouse.move(...P(...pts[0])); await page.mouse.down(); for (const p of pts.slice(1)) await page.mouse.move(...P(...p), { steps: 8 }); await page.mouse.up() },
      tap: (x, y) => page.mouse.click(...P(x, y)),
      key: (k) => page.keyboard.press(k),
      colour: (name) => page.click(`.board-colours button[aria-label="${name}"]`),
    }
  }
  const save = async (name) => {
    await page.click('.board-end .board-done')
    await page.waitForFunction(() => window.__art, null, { timeout: 8000 })
    const art = await page.evaluate(() => window.__art)
    fs.writeFileSync(`doodles/${name}.png`, Buffer.from(art.doodle.split(',')[1], 'base64'))
    console.log(name, 'colours', art.colors.join(' '))
  }

  // a car: ink outline from the shape tools, coloured in with the bucket
  let b = await start()
  await b.key('r'); await b.drag([70, 235], [445, 330])
  await b.key('l'); await b.drag([150, 235], [195, 165]); await b.drag([195, 165], [320, 165]); await b.drag([320, 165], [365, 235])
  await b.drag([258, 165], [258, 235])
  await b.key('c'); await b.drag([110, 288], [200, 378]); await b.drag([315, 288], [405, 378])
  await b.key('b')
  await b.colour('Red'); await b.tap(260, 262); await b.tap(90, 300); await b.tap(425, 300)
  await b.colour('Sky'); await b.tap(215, 205); await b.tap(300, 205)
  await b.colour('Grey'); await b.tap(155, 333); await b.tap(360, 333)
  await save('board-car')

  // a cat: round head and body, pen ears and face, coloured in
  b = await start()
  await b.colour('Brown')
  await b.key('c'); await b.drag([150, 110], [362, 300]); await b.drag([175, 285], [337, 470])
  await b.key('p')
  await b.drag([178, 150], [165, 62], [232, 118]); await b.drag([334, 150], [348, 62], [282, 118])
  await b.colour('Green'); await b.drag([215, 190], [217, 192]); await b.drag([297, 190], [299, 192])
  await b.colour('Ink'); await b.drag([240, 232], [256, 244], [272, 232])
  await b.drag([330, 430], [400, 400], [418, 340])
  await b.key('b')
  await b.colour('Orange'); await b.tap(256, 150); await b.tap(256, 400)
  await b.colour('Peach'); await b.tap(190, 100); await b.tap(322, 100)
  await save('board-cat')
} finally {
  await browser.close()
}
