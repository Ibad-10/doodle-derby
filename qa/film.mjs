// Screenshot the race every N ms to judge the camera and readability. usage: node film.mjs tag riddle
import { launch, page, toRace, sleep, shot } from './lib.mjs'
const [tag = 'film', riddle = '0'] = process.argv.slice(2)
const b = await launch()
const { p } = await page(b, { riddle: Number(riddle) })
await toRace(p)
await sleep(4000)
await p.keyboard.down('KeyW')
for (let i = 0; i < 16; i++) {
  const surface = await p.locator('.surface').textContent().catch(() => '')
  const chips = await p.locator('.gears button').allTextContents().catch(() => [])
  const g = chips.findIndex((c) => c.includes(`(${surface})`))
  if (g >= 0) await p.keyboard.press(`Digit${g + 1}`)
  await shot(p, `${tag}-${String(i).padStart(2, '0')}`)
  console.log(i, (await p.locator('.standings').innerText().catch(() => '')).split('\n')[0], '|', await p.locator('.caption').innerText().catch(() => ''))
  if (await p.locator('.results').count()) break
  await sleep(1500)
}
await b.close()
