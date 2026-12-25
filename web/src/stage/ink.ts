import { makeDoodleSkin } from '../doodle-skin.js'
import { studio } from './portrait'
import stride from './stride.json'

// Reuse the recorded two-foot rig. The skin only reads transforms, so a
// visitor never has to download MuJoCo, upload ink or wait for training.
export async function inflate(doodle: string, still: boolean) {
  const rig = structuredClone(stride)
  const skin = await makeDoodleSkin(doodle, {legs:2}, rig, ['#ea515c','#ffce46'])
  if (!skin) return
  const camera = studio()
  try {
    const sheet = document.createElement('canvas'), size=232
    sheet.width=sheet.height=size*4
    const pen = sheet.getContext('2d')!
    for (let i=0;i<(still?1:16);i++) {
      if (i) Object.assign(rig.data,rig.frames[i%8])
      const {canvas} = camera.take(skin,size,.22-Math.min(1,i/7)*.75)
      pen.drawImage(canvas,(i%4)*size,Math.floor(i/4)*size)
      if (i%4===3) await new Promise(requestAnimationFrame)
    }
    return { url:sheet.toDataURL(), triangles:skin.report.triangles }
  } finally {
    camera.dispose()
    skin.dispose()
  }
}
