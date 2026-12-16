// Every control must fit its viewport or designated scrolling panel. The page itself must never scroll sideways.
import { mkdir, readFile } from 'node:fs/promises'
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '0'
const { chromium } = await import('playwright')
const url = process.argv[2] || 'http://127.0.0.1:4180'
const sizes = [
  [1920, 1080],
  [1280, 720],
  [1280, 528],
  [1024, 422],
  [853, 352],
  [1024, 768],
  [820, 1180],
  [430, 932],
  [390, 844],
  [360, 640],
  [844, 390],
  [667, 375],
]
await mkdir('node_modules/shots/responsive', { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let bad = 0
const workshop = JSON.parse(await readFile('public/fixtures/workshop.json', 'utf8'))
workshop.events.forEach((e) => (e.t *= 0.04))
for (const phone of [false, true]) {
  if(process.argv.includes(phone?'--desktop':'--phone'))continue
  const group = sizes.filter(([w]) => (w < 900 && w !== 853) === phone)
  const [width, height] = group[0]
  const ctx = await browser.newContext({
    viewport: { width, height },
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: 'reduce',
  })
  const p = await ctx.newPage()
  // The daily riddle is stubbed so this check spends no credit.
  await p.route('**/riddle', (r) =>
    r.fulfill({
      json: {
        id: 'lake',
        text: 'The well is two hot hills away, and beyond it the floor turns to glass. Your cousin on the far side has the last mince pie.',
        track: [
          ['sand', 14],
          ['ice', 12],
        ],
      },
    }),
  )
  await p.route(/modal\.run\/(?!riddle)/, (r) => r.abort())
  await p.route('**/mock/creatures**',r=>r.abort())
  await p.route('**/fixtures/workshop.json', (r) => r.fulfill({ json: workshop }))
  await p.goto(url)
  await p.waitForTimeout(1200)
  const check = async (name) => {
    for (const [width, height] of group) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(130)
      const out = await p.evaluate(() => {
        const W = innerWidth,
          H = innerHeight,
          list = []
        if (visualViewport.scale < 0.99) list.push(`unexpected zoom: ${visualViewport.scale}`)
        for (const b of document.querySelectorAll('button')) {
          let r = b.getBoundingClientRect()
          if (!r.width || getComputedStyle(b).visibility === 'hidden') continue
          const label = (b.innerText || b.ariaLabel || '?').trim().slice(0, 20)
          // Portrait tool trays scroll horizontally and the stacked notebook scrolls vertically.
          const panels=[]
          for(let el=b.parentElement;el;el=el.parentElement){
            if(!el.matches('.board-strip,.board-colours,.field-notes,.coach-desk,.sidelines'))continue
            const style=getComputedStyle(el),box=el.getBoundingClientRect()
            const x=style.overflowX==='auto'&&el.scrollWidth>el.clientWidth
            const y=style.overflowY==='auto'&&el.scrollHeight>el.clientHeight
            if(!x&&!y)continue
            panels.push([el,el.scrollLeft,el.scrollTop])
            if(x)el.scrollLeft+=r.left+r.width/2-box.left-box.width/2
            if(y)el.scrollTop+=r.top+r.height/2-box.top-box.height/2
            r=b.getBoundingClientRect()
            if((x&&(r.left<box.left-1||r.right>box.right+1))||(y&&(r.top<box.top-1||r.bottom>box.bottom+1)))
              list.push(`"${label}" clipped in scroll panel`)
          }
          if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)
            list.push(`"${label}" off screen`)
          else if (matchMedia('(pointer:coarse)').matches && Math.min(r.width, r.height) < 43.9)
            list.push(`"${label}" only ${Math.round(Math.min(r.width, r.height))}px`)
          const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
          if(top?.closest('.audio,.home-button,.demo')&&!b.contains(top))list.push(`"${label}" under navigation`)
          for(const [el,left,top] of panels){el.scrollLeft=left;el.scrollTop=top}
        }
        if (document.documentElement.scrollWidth > W + 1) list.push('scrolls sideways')
        return list
      })
      bad += out.length
      console.log(
        `${out.length ? 'FAIL' : 'ok  '} ${width}x${height} ${name}${out.length ? ': ' + out.join(', ') : ''}`,
      )
      await p.screenshot({ path: `node_modules/shots/responsive/${name}-${width}x${height}.png` })
    }
  }
  const press = async (name) => {
    await p
      .getByRole('button', { name })
      .first()
      .evaluate((b) => b.click())
    await p.waitForTimeout(1300)
  }
  try {
    await check('title')
    await press(/play/i)
    await check('riddle')
    await press(/start drawing/i)
    await check('draw')
    await p.locator('.board-sheet canvas[data-tool]').click()
    await press(/^Done$/)
    await p.getByText('Your gears').waitFor()
    await check('notebook')
    if(process.argv.includes('--board'))continue
    await press(/^Race$/)
    await p.locator('.surface').waitFor()
    await check('race')
    await p.keyboard.down('w')
    await p.keyboard.down('Shift')
    await p.locator('.surface').filter({ hasText: /ice/i }).waitFor({ timeout: 90000 })
    await p.keyboard.press('Digit2')
    await p.locator('.results').waitFor({ timeout: 120000 })
    await check('results')
    await press(/^My creatures$/)
    await p.locator('.g-card').first().waitFor()
    await check('gallery')
  } catch (e) {
    bad++
    console.log(`FAIL ${width}x${height} ${e.message.split('\n')[0]}`)
  }finally{await ctx.close()}
}
await browser.close()
console.log(bad ? `${bad} problems` : 'all sizes fine')
process.exit(bad ? 1 : 0)
