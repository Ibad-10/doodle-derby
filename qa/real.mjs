// One REAL drawing against the live backend (costs credit; cap 6 in total, tracked in real-count.txt).
// usage: node real.mjs tag doodle
import { readFile, writeFile } from 'node:fs/promises'
import { launch, shot, btn, draw, startRace, drive, sleep, URL_, API } from './lib.mjs'
const [tag = 'real', kind = 'camel'] = process.argv.slice(2)
const countFile = new URL('./real-count.txt', import.meta.url)
const used = Number(await readFile(countFile, 'utf8').catch(() => '0'))
if (used >= 6) throw Error('real drawing cap reached')
const b = await launch()
const ctx = await b.newContext({ viewport: { width: 960, height: 540 } })
const log = []
let creates = 0
await ctx.route(API + '/**', async (route) => {
  const r = route.request()
  const u = new URL(r.url())
  if (u.pathname === '/creatures' && r.method() === 'POST') {
    if (creates >= 1) return route.abort() // never more than one real drawing per run (blocks leg-fix resubmits)
    creates++
    await writeFile(countFile, String(used + creates))
  }
  log.push(`${((Date.now() - T) / 1000).toFixed(1)}s ${r.method()} ${u.pathname}${u.search}`)
  route.fallback()
})
const p = await ctx.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const T = Date.now()
const t = (s) => console.log(`[${((Date.now() - T) / 1000).toFixed(1)}s] ${s}`)
try {
  await p.goto(URL_)
  await btn(p, 'Play').click()
  await btn(p, 'Start drawing').click({ timeout: 20000 })
  const riddle = await p.locator('.tools p, .desk p').first().innerText().catch(() => '')
  t('riddle: ' + riddle.slice(0, 80))
  await draw(p, kind)
  await btn(p, 'Done').click()
  t('done')
  for (let i = 0; i < 12; i++) {
    await sleep(5000)
    await shot(p, `${tag}-w${String(i).padStart(2, '0')}`)
    const head = await p.locator('.reveal').innerText().catch(() => '')
    t(`workshop: ${head.replace(/\n+/g, ' | ').slice(0, 160)}`)
    if (await p.getByRole('button', { name: 'Race', exact: true }).count()) break
  }
  const book = await p.locator('.book').innerText().catch(() => '')
  console.log('NOTEBOOK:\n' + book.replace(/\n{2,}/g, '\n').slice(0, 2500))
  await p.getByRole('button', { name: 'Race', exact: true }).click({ timeout: 90000 })
  t('race')
  await startRace(p)
  await sleep(3500)
  await shot(p, `${tag}-race1`)
  const ok = await drive(p, { timeout: 90000 })
  await sleep(4000)
  await shot(p, `${tag}-results`)
  t('finished ' + ok + ': ' + (await p.locator('.results').innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 400))
} catch (e) {
  t('FAIL ' + e.message.split('\n')[0])
  await shot(p, `${tag}-fail`).catch(() => {})
}
console.log(log.join('\n'))
console.log('errors', errors)
await b.close()
