// Measure main-thread stalls around the finish -> results switch. usage: node hang.mjs tag
import { launch, page, toRace, drive, sleep, shot } from './lib.mjs'
const [tag = 'hang'] = process.argv.slice(2)
const b = await launch()
const { p, errors } = await page(b)
await p.addInitScript(() => {
  window.__gaps = []
  let last = performance.now()
  setInterval(() => {
    const now = performance.now()
    if (now - last > 250) window.__gaps.push([Math.round(now), Math.round(now - last), document.querySelector('.stage')?.className])
    last = now
  }, 50)
  new PerformanceObserver((l) => l.getEntries().forEach((e) => e.duration > 200 && window.__gaps.push(['longtask', Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] })
})
await p.reload()
const T = Date.now()
await toRace(p)
await drive(p, { timeout: 90000 })
console.log(`results visible at ${((Date.now() - T) / 1000).toFixed(1)}s`)
for (let i = 0; i < 6; i++) {
  const t0 = Date.now()
  await p.evaluate(() => 1)
  console.log(`evaluate round trip ${Date.now() - t0} ms`)
  await sleep(1500)
}
await shot(p, `${tag}-results`)
console.log('gaps', JSON.stringify(await p.evaluate(() => window.__gaps)))
console.log('errors', errors.filter((e) => !/Failed to load/.test(e)))
await b.close()
