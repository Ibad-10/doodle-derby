// Click every control on the drawing board and check that the paper changes as expected.
// usage: node board.mjs tag
import { launch, page, shot, btn, sleep } from './lib.mjs'
const [tag = 'bd'] = process.argv.slice(2)
const b = await launch()
const { p, errors, log } = await page(b)
await btn(p, 'Play').click()
await btn(p, 'Start drawing').click({ timeout: 20000 })
const sheet = p.locator('.board-sheet canvas, .sheet canvas').last()
await sheet.waitFor()
const box = await sheet.boundingBox()
const at = (x, y) => [box.x + x * box.width, box.y + y * box.height]
const ink = () => p.evaluate(() => [...document.querySelectorAll('.board-sheet canvas, .sheet canvas')].map((c) => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
  let n = 0
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235)) n++
  return n
}))
async function stroke(pts) {
  await p.mouse.move(...at(...pts[0]))
  await p.mouse.down()
  for (const q of pts.slice(1)) await p.mouse.move(...at(...q), { steps: 5 })
  await p.mouse.up()
}
const res = []
const step = async (name, fn) => {
  const before = await ink()
  try {
    await fn()
    await sleep(250)
    res.push(`${name}: ${before} -> ${await ink()}`)
  } catch (e) {
    res.push(`${name}: ERROR ${e.message.split('\n')[0].slice(0, 100)}`)
  }
}
const click = (name) => p.getByRole('button', { name, exact: true }).click()
await step('Done on empty', async () => { await click('Done'); res.push('  alert: ' + (await p.locator('[role=alert]').first().innerText().catch(() => ''))) })
await step('Pen stroke', async () => { await click('Pen'); await stroke([[0.2, 0.2], [0.5, 0.3], [0.8, 0.2]]) })
for (const s of [1, 2, 3, 4, 5]) await step(`Size ${s} stroke`, async () => { await click(`Size ${s}`); await stroke([[0.1, 0.3 + s * 0.08], [0.4, 0.3 + s * 0.08]]) })
await step('Line', async () => { await click('Line'); await stroke([[0.5, 0.4], [0.9, 0.9]]) })
await step('Circle', async () => { await click('Circle'); await stroke([[0.6, 0.6], [0.75, 0.75]]) })
await step('Rectangle', async () => { await click('Rectangle'); await stroke([[0.05, 0.75], [0.3, 0.95]]) })
await step('Red + Fill inside rectangle', async () => { await click('Red'); await click('Fill'); await p.mouse.click(...at(0.17, 0.85)) })
await step('Fill outside (whole paper?)', async () => { await click('Blue'); await click('Fill'); await p.mouse.click(...at(0.95, 0.05)) })
await shot(p, `${tag}-filled`)
await step('Undo', () => click('Undo'))
await step('Undo again', () => click('Undo'))
await step('Redo', () => click('Redo'))
await step('Eraser', async () => { await click('Eraser'); await stroke([[0.1, 0.2], [0.9, 0.2]]) })
await step('Mirror then pen', async () => { await click('Mirror'); await click('Pen'); await click('Green'); await stroke([[0.1, 0.1], [0.3, 0.15]]) })
await shot(p, `${tag}-mirror`)
await step('Mirror off', () => click('Mirror'))
for (const c of ['Ink', 'Orange', 'Gold', 'Pink', 'Purple', 'Sky', 'Teal', 'Lime', 'Brown', 'Peach', 'Lilac', 'Mint', 'Lemon', 'Grey', 'Black']) await step(`colour ${c}`, async () => { await click(c); await stroke([[0.45, 0.5], [0.5, 0.52]]) })
const timer = async () => (await p.locator('text=/^\\d+s$/').first().innerText().catch(() => '?'))
await step('+30 s', async () => { const a = await timer(); await click('Add 30 seconds'); await sleep(200); res.push(`  timer ${a} -> ${await timer()}`) })
await step('+30 s again', async () => { const a = await timer(); await click('Add 30 seconds'); await sleep(200); res.push(`  timer ${a} -> ${await timer()}`) })
await step('Ideas', async () => { await click('Ideas'); await sleep(600); res.push('  ideas: ' + (await p.locator('.board, .desk, main, section').first().innerText()).replace(/\n+/g, ' / ').slice(0, 200)); await shot(p, `${tag}-ideas`) })
await p.keyboard.press('Escape')
await step('Surprise me', async () => { await click('Surprise me'); await sleep(800); await shot(p, `${tag}-surprise`) })
await step('Surprise me x2 (dblclick)', async () => { await p.getByRole('button', { name: 'Surprise me', exact: true }).dblclick(); await sleep(800) })
await step('Clear', () => click('Clear'))
await step('Undo after clear', () => click('Undo'))
await shot(p, `${tag}-final`)
await step('Keyboard ctrl+z', () => p.keyboard.press('Control+z'))
await step('Done', async () => { await click('Done'); await sleep(1500); res.push('  page: ' + (await p.evaluate(() => document.querySelector('.stage')?.className))) })
console.log(res.join('\n'))
console.log('posts:', log.filter((l) => l.startsWith('POST')).join(', '))
console.log('errors:', errors.filter((e) => !/Failed to load/.test(e)).join(' ; '))
await b.close()
