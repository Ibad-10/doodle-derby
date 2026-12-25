// Pictures of the moments that count: hits, launches, jumps, the line. node moments.mjs <390|844|1280> <query>
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const web = fileURLToPath(new URL('../../../web/', import.meta.url)), { chromium } = createRequire(web + 'package.json')('playwright')
const { createServer } = await import(new URL('../../../web/node_modules/vite/dist/node/index.js', import.meta.url))
const [size = '390', query = 'course=desert&shapes'] = process.argv.slice(2), [width, height] = { 390: [390, 844], 844: [844, 390], 1280: [1280, 720] }[size]
const dir = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(dir, { recursive: true })
const server = await createServer({ root: web, envDir: false, cacheDir: web + 'node_modules/.vite-race', logLevel: 'error', server: { hmr: false, host: '127.0.0.1' }, define: { 'import.meta.env.VITE_API_URL': '""' } })
await server.listen()
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
try {
  const p = await browser.newPage({ viewport: { width, height } }); p.on('pageerror', (e) => console.log('ERROR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)))
  await p.goto(`${server.resolvedUrls.local[0]}race.html?${query}&stats`); await p.getByRole('button', { name: 'Start race' }).click({ timeout: 60000 })
  const count = {}, shoot = async (what, n = 3) => { count[what] = (count[what] ?? 0) + 1; if (count[what] > 2) return; for (let i = 0; i < n; i++) { await p.screenshot({ path: `${dir}m-${size}-${what}${count[what]}-${i}.jpg`, type: 'jpeg', quality: 82 }); await p.waitForTimeout(60) } }
  await p.waitForFunction(() => window.heat?.clock > 0.5, null, { timeout: 60000 })
  let was = {}, jumped = 0
  while (!(await p.locator('[data-result]').count())) {
    const now = await p.evaluate(() => { const r = heat.racers[0]; return { t: heat.clock, dizzy: feel.bodies[0].dizzy, up: r.high - r.meta.z0, vz: r.data.qvel[2], done: r.finishedAt, wait: r.jumpWait, s: r.s } }).catch(() => null)
    if (!now) break
    if (now.dizzy > 1.2 && !(was.dizzy > 1.2)) await shoot('hit', 4)
    else if (now.vz > 4.3) await shoot('launch', 4)
    else if (now.done && !was.done) { await shoot('line', 4); await p.waitForTimeout(1500); await shoot('party', 2) }
    if (now.t > jumped + 7) { jumped = now.t; await p.keyboard.press('Space'); await p.waitForTimeout(130); await shoot('jump', 5) }
    was = now; await p.waitForTimeout(25)
  }
  await p.waitForTimeout(3500); await p.screenshot({ path: `${dir}m-${size}-podium.jpg`, type: 'jpeg', quality: 82 }); console.log(JSON.stringify(count))
} finally { await browser.close(); await server.close() }
