// Frame times of one race on a slowed processor, from a built copy. Run: node lab/phone/speed.mjs <built folder> [course] [slowdown]
import { chromium } from '../../web/node_modules/playwright/index.mjs'
import { preview } from '../../web/node_modules/vite/dist/node/index.js'
const [folder, course = 'mountain', slow = '4'] = process.argv.slice(2)
const s = await preview({ root: folder, build: { outDir: folder }, logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } })
const b = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage()
await p.addInitScript(() => { window.sizes = 0; for (const k of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k); Object.defineProperty(HTMLCanvasElement.prototype, k, { ...d, set(v) { window.sizes++; d.set.call(this, v) } }) } })
await p.goto(`${s.resolvedUrls.local[0]}race.html?stats&course=${course}`)
const cdp = await p.context().newCDPSession(p)
await p.getByRole('button', { name: 'Start race' }).click({ timeout: 60000 })
await cdp.send('Emulation.setCPUThrottlingRate', { rate: +slow })
const r = await p.evaluate(() => new Promise((done) => { const t = [], start = performance.now(), from = window.sizes; let last = start; const f = (n) => { t.push(n - last); last = n; n - start < 28000 ? requestAnimationFrame(f) : done({ t: t.slice(5), sizes: window.sizes - from }) }; requestAnimationFrame(f) }))
const a = r.t.toSorted((x, y) => x - y), at = (q) => a[Math.floor(a.length * q)].toFixed(0)
console.log(`${folder.split(/[\\/]/).pop()} ${course} x${slow}: ${(a.length / 28).toFixed(1)} a second; middle ${at(.5)} p95 ${at(.95)} worst ${a.at(-1).toFixed(0)} ms; over 100 ms: ${a.filter((x) => x > 100).length}; canvas resized ${r.sizes} times`)
await b.close(); await s.close(); process.exit()
