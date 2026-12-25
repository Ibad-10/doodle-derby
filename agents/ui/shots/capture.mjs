// Run from the repository root. No server, account or live game required.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from '../../../web/node_modules/playwright/index.mjs'

const url = new URL('../mock.html', import.meta.url)
const source = await readFile(new URL('../../../web/src/game.ts', import.meta.url), 'utf8')
const title = source.match(/export const title = '([^']+)'/)[1]
const states = ['title', 'lobby', 'draw', 'start', 'flow', 'close', 'solved', 'artist', 'reveal', 'race', 'podium', 'share']
const errors = []
const cardOnly = process.argv.includes('--card')
function luminance(color) {
  const linear = color.match(/[0-9a-f]{2}/gi).map(hex => {
    const channel = parseInt(hex,16)/255
    return channel <= .04045 ? channel/12.92 : ((channel+.055)/1.055)**2.4
  })
  return .2126*linear[0] + .7152*linear[1] + .0722*linear[2]
}
function checkContrast(tokens, pairs) {
  return pairs.map(pair => {
    const [low,high] = pair.split('/').map(k=>luminance(tokens[k]??k)).sort((a,b)=>a-b)
    const ratio = (high+.05)/(low+.05)
    assert.ok(ratio>=4.5,pair)
    return `${pair} ${ratio.toFixed(2)}`
  }).join(', ')
}
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.on('pageerror', e => errors.push(e.message))
  page.on('requestfailed', r => errors.push(r.url()))
  for (const [width, height] of cardOnly ? [] : [[390,844], [844,390], [1280,720]]) {
    await page.setViewportSize({width,height})
    for (const state of states) {
      await page.goto(`${url.href}#${state}`)
      await page.waitForSelector(`main[data-screen="${state}"]`, {timeout: 2500})
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(Array.from(document.images, i => i.decode()))
      })
      const issues = await page.evaluate(({state,title}) => {
        const issues = []
        const $ = s => document.querySelector('main '+s)
        const text = document.querySelector('main').innerText
        const keyboard = $('.keyboard')
        const input = $('input[name=guess]')
        if (['start','flow','close'].includes(state)) {
          if (!input || (innerWidth < 900 && (!keyboard || input.getBoundingClientRect().bottom > keyboard.getBoundingClientRect().top))) issues.push('composer')
        } else if (input || keyboard) issues.push('unexpected composer')
        if (['start','flow','close','solved','artist'].includes(state)) {
          if (/penguin/i.test(document.querySelector('main').outerHTML)) issues.push('premature answer')
          if (document.querySelectorAll('.letters span').length !== 7) issues.push('letter count')
        }
        if (['title','share'].includes(state) && !text.replace(/\s+/g,' ').includes(title)) issues.push('title')
        if (state==='reveal' && !/penguin/i.test(text)) issues.push('missing answer')
        if (state==='close' && !/so close!/i.test(text)) issues.push('near miss')
        if (['solved','artist'].includes(state) && !text.includes('Mia got it!')) issues.push('hidden guess')
        if (state==='podium' && document.querySelectorAll('.place button').length!==5) issues.push('votes')
        if (document.getAnimations().some(a=>a.playState==='running')) issues.push('motion')
        for (const el of document.querySelectorAll('main :is(button,input,h1,h2,.letters,.line,.crew,.page,.board,.pair)')) {
          const {width,height,top,bottom,left,right} = el.getBoundingClientRect()
          if (!width) continue
          if (el.matches('button,input') && (width<43.99 || height<43.99)) issues.push(`small ${el.outerHTML.slice(0,55)}`)
          if (left < -1 || right > innerWidth+1 || top < -1 || bottom > innerHeight+1) issues.push(`outside ${el.className} ${el.innerText}`)
          if (el.matches('button,.line,.crew') && el.scrollWidth > el.clientWidth+1) issues.push(`overflow ${el.innerText}`)
        }
        return issues
      },{state,title})
      if (issues.length) errors.push([width,state,...issues])
      if (width===390 && ['title','lobby'].includes(state)) {
        const tokens = await page.evaluate(() => {
          const style=getComputedStyle(document.querySelector('main'))
          return Object.fromEntries([...style].filter(k=>k.startsWith('--')).map(k=>[k.slice(2),style.getPropertyValue(k).trim()]))
        })
        if (state==='title') {
          console.log(checkContrast(tokens,['ink/paper','ink/#ffffff','ink/sun','good/mint','good/paper','warn/#ffffff','#4b5b72/#ffffff']))
          console.log(checkContrast(tokens,['ink/p1','ink/p2','ink/p3','ink/p4','ink/p5']))
        }
        console.log(state==='title'?'Desert':'Snow',checkContrast(tokens,['sky/#ffffff','ink/ground','shade/#ffffff','accent/#ffffff','accent/paper']))
      }
      await page.screenshot({path:`agents/ui/shots/${width}-${state}.png`})
    }
    console.log(`${width}x${height}: ${states.length} screens`)
  }
  // Centering 675px inside 720px gives a half-pixel origin. Capture at native size.
  await page.setViewportSize({width:1200,height:675})
  await page.goto(`${url.href}#share`)
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(Array.from(document.images, i => i.decode()))
  })
  const png = await page.screenshot({path:'agents/ui/shots/card.png'})
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,675])
  assert.deepEqual(errors,[])
  console.log('PASS: card.png 1200x675')
  if (!cardOnly) {
    await checkReplay(page)
  }
} finally {
  await browser.close()
}

async function checkReplay(page) {
  await page.goto(`${url.href}#flow`)
  await page.locator('input[name=guess]').fill('a very fast duck')
  assert.equal(await page.locator('input[name=guess]').inputValue(),'a very fast duck')
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowRight')
  await page.waitForSelector('main[data-screen=close]')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.keyboard.press('m')
  await page.getByText('Replay guesses').click()
  await page.waitForSelector('main[data-screen=start]')
  const pencil = page.locator('.pencil')
  const before = await pencil.getAttribute('transform')
  await page.waitForTimeout(350)
  assert.notEqual(await pencil.getAttribute('transform'),before)
  await page.waitForSelector('main[data-screen=reveal]', {timeout:20000})
  assert.deepEqual(errors,[])
  console.log('PASS: frames, 44px targets, keyboard, answer visibility, reduced motion, entry, navigation, votes, replay')
}
