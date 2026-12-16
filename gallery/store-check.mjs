// Store rules in a real browser: newest 24 kept, results and GLB attach to the right slot, early GLB waits for its save.
import { fileURLToPath } from 'node:url'
import { chromium } from '../web/node_modules/playwright/index.mjs'
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await page.goto('http://localhost:5199/?empty')
  await page.waitForSelector('.g-slot')
  const file = '/@fs/' + fileURLToPath(new URL('../web/src/gallery-store.ts', import.meta.url)).replace(/\\/g, '/')
  const out = await page.evaluate(async (file) => {
    const s = await import(file)
    const [c] = await (await fetch('/fixtures/rivals-lake.json')).json()
    const log = []
    for (const old of await s.listCreatures()) await s.removeCreature(old.id)
    await s.addGlb('early', new Blob(['glb'], { type: 'model/gltf-binary' }))
    await s.saveCreature({ ...c, id: 'early', name: 'Early' })
    log.push('early glb attached: ' + !!(await s.listCreatures()).find((i) => i.id === 'early')?.glb)
    for (let i = 0; i < 26; i++) {
      await s.saveCreature({ ...c, id: 'n' + i, name: 'N' + i })
      await new Promise((r) => setTimeout(r, 3))
    }
    const all = await s.listCreatures()
    log.push('kept: ' + all.length + ', newest: ' + all[0].id + ', oldest kept: ' + all.at(-1).id)
    await s.saveCreature({ ...c, id: 'n25', name: 'N25', doodle: c.doodle.slice(0, -8) + 'AAAAAAAA' })
    await s.addResult('n25', { track: 'lake', time: 20, place: 1 })
    const after = await s.listCreatures()
    const fresh = after.find((i) => i.id.startsWith('n25~'))
    log.push('same id, new drawing -> own slot: ' + !!fresh + ', result on new slot: ' + fresh?.results.length + ', old slot results: ' + after.find((i) => i.id === 'n25')?.results.length)
    return log
  }, file)
  console.log(out.join('\n'))
} finally {
  await browser.close()
}
