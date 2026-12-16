// For each doodle: draw it, go through the (mocked) workshop, and screenshot the drawing and the racer.
// usage: node gallery.mjs tag [doodle names...]
import { launch, page, shot, btn, draw, startRace, sleep, doodles } from './lib.mjs'
const [tag = 'g', ...names] = process.argv.slice(2)
const b = await launch()
for (const kind of names.length ? names : Object.keys(doodles)) {
  const { p, ctx, errors } = await page(b)
  try {
    await btn(p, 'Play').click()
    await btn(p, 'Start drawing').click({ timeout: 15000 })
    await draw(p, kind)
    await shot(p, `${tag}-${kind}-1draw`)
    await btn(p, 'Done').click()
    await sleep(2200)
    await shot(p, `${tag}-${kind}-2hatch`)
    await p.getByRole('button', { name: 'Race', exact: true }).click({ timeout: 60000 })
    await startRace(p)
    await sleep(2500)
    await shot(p, `${tag}-${kind}-3start`)
    await p.keyboard.down('KeyW')
    await sleep(3500)
    await shot(p, `${tag}-${kind}-4run`)
    await p.keyboard.up('KeyW')
    console.log(kind, 'ok', errors.filter((e) => !/404|Failed to load/.test(e)).join(' ; ').slice(0, 200))
  } catch (e) {
    await shot(p, `${tag}-${kind}-fail`).catch(() => {})
    console.log(kind, 'FAIL', e.message.split('\n')[0])
  }
  await ctx.close()
}
await b.close()
