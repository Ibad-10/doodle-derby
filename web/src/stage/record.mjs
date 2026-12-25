// Offline art tool: node web/src/stage/record.mjs. No physics engine on the title.
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../../',import.meta.url))
const server = await createServer({root,envDir:false,configFile:false,server:{host:'127.0.0.1',port:0,hmr:false}})
let browser
try {
  await server.listen()
  browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
  const page = await browser.newPage()
  await page.route('**/blank', r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  await page.goto(server.resolvedUrls.local[0]+'blank')
  const { sheets, rig, times } = await page.evaluate(async only => {
    const { Racer } = await import('/src/sim.js')
    const { physics } = await import('/src/engine.ts')
    const { makeClaySkin } = await import('/src/clay-skin.js')
    const { studio } = await import('/src/stage/portrait.ts')
    const { GLTFLoader } = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
    const camera = studio(), sheets = {}, times = {}
    const team = await (await fetch('/fixtures/rivals-lake.json')).json()
    let rig
    for (const c of team) {
      if (only && c.name.toLowerCase()!==only) continue
      const r = new Racer(await physics,c)
      const skin = makeClaySkin((await new GLTFLoader().loadAsync(c.skin_url)).scene,r,{guess:c.name})
      const sheet = document.createElement('canvas'), size = 352
      sheet.width=sheet.height=size*4
      const frame = () => ({xpos:Array.from(r.data.xpos.slice(0,3*r.meta.bodies)),xquat:Array.from(r.data.xquat.slice(0,4*r.meta.bodies))})
      if (c.name==='Penguin') {
        const n = r.parts.at(-1).geom+1
        rig={model:{nbody:r.meta.bodies,body_parentid:Array.from(r.model.body_parentid.slice(0,r.meta.bodies))},
          meta:{legs:r.meta.legs},parts:r.parts, data:{...frame(),geom_xpos:Array.from(r.data.geom_xpos.slice(0,n*3)),
            geom_xmat:Array.from(r.data.geom_xmat.slice(0,n*9))}, frames:[]}
      }
      for (let i=0;i<16;i++) {
        if (i===1) for (let k=0;k<42;k++) r.update(1/60,{throttle:1,gear:0})
        if (i) r.update(1/(8*c.gears[0].gait.freq),{throttle:1,gear:0})
        if (c.name==='Penguin' && i>=8) rig.frames.push(frame())
        const {canvas} = camera.take(skin,size,1.13-Math.min(1,i/7)*1.96)
        sheet.getContext('2d').drawImage(canvas,(i%4)*size,Math.floor(i/4)*size)
      }
      sheets[c.name.toLowerCase()]=sheet.toDataURL('image/webp',.88).split(',')[1]
      r.reset()
      while (!r.finishedAt && r.time<120) r.update(1/60,r.autopilot(1/60,.9))
      times[c.name] = r.finishedAt
      skin.dispose()
      r.dispose()
    }
    camera.dispose()
    return {sheets, rig, times}
  },process.argv[2])
  for (const [name,data] of Object.entries(sheets)) {
    const bytes=Buffer.from(data,'base64')
    await writeFile(new URL(name+'.webp',import.meta.url),bytes)
    console.log(name,bytes.length,times[name[0].toUpperCase()+name.slice(1)])
  }
  if (rig) await writeFile(new URL('stride.json',import.meta.url),JSON.stringify(rig,(_,v)=>typeof v==='number'?+v.toFixed(5):v))
} finally {
  await browser?.close()
  await server.close()
}
