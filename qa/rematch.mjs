// Repro hunt: several rematches, logging page errors with the current screen and stack.
import { launch, page, btn, draw, drive, toRace, sleep, shot, startRace } from './lib.mjs'
const [tag = 'rm', n = '3', riddle = '0'] = process.argv.slice(2)
const b = await launch()
const { p } = await page(b, { riddle: Number(riddle) })
const where = () => p.evaluate(() => document.querySelector('.stage')?.className ?? 'no stage').catch(() => 'dead')
p.on('pageerror', async (e) => console.log(`ERROR at [${await where()}]: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 6).join('\n')}`))
p.on('crash', () => console.log('PAGE CRASHED'))
for (let i = 0; i < Number(n); i++) {
  try {
    if (i === 0) await toRace(p)
    else {
      console.log('click rematch', await where())
      await btn(p, 'Redraw and rematch').click()
      await sleep(300)
      console.log('after rematch', await where())
      await draw(p)
      await btn(p, 'Done').click()
      await p.getByRole('button', { name: 'Race', exact: true }).click({ timeout: 60000 })
      await startRace(p)
    }
    await sleep(4000)
    const ok = await drive(p, { timeout: 120000 })
    console.log(`race ${i + 1} finished ${ok}`, await where(), await p.locator('.results h1').innerText().catch(() => ''))
    await sleep(2500)
  } catch (e) {
    console.log('step fail', e.message.split('\n')[0], await where())
    await shot(p, `${tag}-fail-${i}`)
    break
  }
}
const txt = await p.locator('body').innerText().catch(() => 'dead')
console.log('final body:', txt.slice(0, 200).replace(/\n+/g, ' | '))
await shot(p, `${tag}-final`)
await b.close()
