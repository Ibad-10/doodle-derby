// A new player: holds W only (no gears, no jumps), logs what the screen says every 2 s.
// usage: node newbie.mjs tag [riddle] [races]
import { launch, page, shot, btn, draw, toWorkshop, startRace, sleep } from './lib.mjs'
const [tag = 'nb', riddle = '0', races = '1'] = process.argv.slice(2)
const b = await launch()
const { p, errors } = await page(b, { riddle: Number(riddle) })
const T = Date.now()
const say = (s) => console.log(`[${((Date.now() - T) / 1000).toFixed(0)}s] ${s}`)
for (let r = 0; r < Number(races); r++) {
  if (r === 0) await toWorkshop(p, ['camel', 'car', 'snowman'][r])
  else {
    await btn(p, 'Redraw and rematch').click()
    await draw(p, ['camel', 'car', 'snowman'][r])
    await btn(p, 'Done').click()
  }
  await p.getByRole('button', { name: 'Race', exact: true }).click({ timeout: 60000 })
  await startRace(p)
  const card = await p.locator('.race').innerText({ timeout: 1000 }).catch(() => '')
  say('race screen: ' + card.replace(/\n+/g, ' | ').slice(0, 300))
  await p.keyboard.down('KeyW')
  let n = 0
  while (!(await p.locator('.results').count()) && n < 40) {
    await sleep(2000)
    if (await p.locator('.results').count()) break
    const st = (await p.locator('.standings').innerText({ timeout: 1000 }).catch(() => '')).split('\n')[0]
    const cap = await p.locator('.caption').innerText({ timeout: 1000 }).catch(() => '')
    const surf = await p.locator('.surface').innerText({ timeout: 1000 }).catch(() => '')
    const gear = await p.locator('.gears button.active').innerText({ timeout: 1000 }).catch(() => '')
    say(`${st} | ${surf} | gear ${gear.replace(/\n/g, ' ')} | "${cap}"`)
    if (n % 5 === 2) await shot(p, `${tag}-r${r}-${n}`)
    n++
  }
  await p.keyboard.up('KeyW')
  await sleep(3000)
  await shot(p, `${tag}-r${r}-results`)
  say('RESULTS: ' + (await p.locator('.results').innerText().catch(() => 'none')).replace(/\n+/g, ' | ').slice(0, 400))
}
say('errors: ' + errors.filter((e) => !/Failed to load/.test(e)).join(' ; '))
await b.close()
