// Full loop: title -> riddle -> draw -> workshop -> race -> results -> rematch, with screenshots.
// usage: node loop.mjs [tag] [riddle 0|1] [mode]
import { launch, page, shot, btn, draw, drive, sleep, startRace } from './lib.mjs'
const tag = process.argv[2] ?? 'r1'
const riddle = Number(process.argv[3] ?? 0)
const mode = process.argv[4] ?? 'ok'
const b = await launch()
const { p, log, errors } = await page(b, { riddle, mode })
const t = (s) => console.log(`[${((Date.now() - T) / 1000).toFixed(1)}s] ${s}`)
const T = Date.now()
try {
  await sleep(1500)
  await shot(p, `${tag}-01-title`)
  await btn(p, 'Play').click()
  await btn(p, 'Start drawing').waitFor({ timeout: 15000 })
  await sleep(1800)
  await shot(p, `${tag}-02-riddle`)
  await btn(p, 'Start drawing').click()
  await draw(p)
  await shot(p, `${tag}-03-draw`)
  await btn(p, 'Done').click()
  t('done clicked')
  await sleep(1000)
  await shot(p, `${tag}-04-hatch`)
  await sleep(4000)
  await shot(p, `${tag}-05-workshop-early`)
  await sleep(8000)
  await shot(p, `${tag}-06-workshop-mid`)
  await p.getByRole('button', { name: 'Race', exact: true }).waitFor({ timeout: 90000 })
  t('race button')
  await shot(p, `${tag}-07-workshop-done`)
  await p.getByRole('button', { name: 'Race', exact: true }).click()
  await sleep(1500)
  await shot(p, `${tag}-08-ready`)
  await startRace(p)
  await sleep(1200)
  await shot(p, `${tag}-09-countdown`)
  const driving = drive(p, { timeout: 120000 })
  await sleep(9000)
  await shot(p, `${tag}-10-race`)
  await sleep(6000)
  await shot(p, `${tag}-11-race2`)
  const ok = await driving
  t('finished: ' + ok)
  await sleep(2500)
  await shot(p, `${tag}-12-results`)
  console.log('results text:', (await p.locator('.results').innerText().catch(() => 'none')).replace(/\n+/g, ' | '))
  await btn(p, 'Coach\'s notebook').click()
  await sleep(800)
  await shot(p, `${tag}-13-notebook`)
  await btn(p, 'Back to results').click()
  await btn(p, 'Redraw and rematch').click()
  await sleep(1000)
  await shot(p, `${tag}-14-rematch-draw`)
  console.log('rematch screen has canvas:', await p.locator('.desk canvas').count())
} catch (e) {
  console.log('FAIL', e.message.split('\n')[0])
  await shot(p, `${tag}-fail`).catch(() => console.log('fail shot timed out'))
}
const counts = {}
for (const l of log) {
  const k = l.replace(/\?.*/, '').replace(/creatures\/\w+/, 'creatures/ID')
  counts[k] = (counts[k] ?? 0) + 1
}
console.log('api counts:', JSON.stringify(counts))
console.log('errors:', errors.slice(0, 10))
await b.close()
