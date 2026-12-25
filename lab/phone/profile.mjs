// Where a slow phone's time goes in a race. Run: node lab/phone/profile.mjs [course] [slowdown]
import { chromium } from '../../web/node_modules/playwright/index.mjs'
const [course = 'mountain', slow = '4'] = process.argv.slice(2)
const b = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage()
const cdp = await p.context().newCDPSession(p)
await cdp.send('Emulation.setCPUThrottlingRate', { rate: +slow })
await p.goto('http://127.0.0.1:4401/race.html?stats&course=' + course)
await p.getByRole('button', { name: 'Start race' }).click({ timeout: 60000 })
await p.waitForFunction(() => window.heat?.clock > 4, null, { timeout: 60000 }); await cdp.send('Profiler.enable')
for (const from of [0]) {
  await p.waitForTimeout(from * 1000)
  await cdp.send('Profiler.start')
  const frames = await p.evaluate(() => new Promise((done) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 5000 ? requestAnimationFrame(f) : done(n) }; f() }))
  const { profile } = await cdp.send('Profiler.stop')
  const self = new Map(), byId = new Map(profile.nodes.map((n) => [n.id, n])), parent = new Map(), total = new Map()
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
  const label = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber + 1}`
  let sum = 0
  profile.samples.forEach((id, i) => { const ms = profile.timeDeltas[i] / 1000, n = byId.get(id); sum += ms; self.set(label(n), (self.get(label(n)) ?? 0) + ms); const seen = new Set(); for (let k = id; k; k = parent.get(k)) { const l = label(byId.get(k)); if (!seen.has(l)) { seen.add(l); total.set(l, (total.get(l) ?? 0) + ms) } } })
  const top = (m, n) => [...m].sort((a, c) => c[1] - a[1]).slice(0, n).map(([k, v]) => `${(100 * v / sum).toFixed(1).padStart(5)}%  ${k}`).join('\n')
  console.log(`--- ${frames / 5} pictures a second\nSELF\n${top(self, 14)}\nWITH CHILDREN\n${top(total, 60)}`)
}
await b.close()
