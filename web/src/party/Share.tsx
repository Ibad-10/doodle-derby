import { useState } from 'react'
import { title } from '../game'

type Props = {
  image: string
  place: string
  world: 'desert'|'mountain'
  dnf?: boolean
  doodle: string
  line?: string
}

async function picture({ image, place, world, dnf, doodle, line }: Props) {
  const page = document.createElement('canvas')
  page.width = 1200
  page.height = 675
  const g = page.getContext('2d')!
  const img = new Image()
  img.src = doodle
  const clay = new Image()
  clay.src = image
  await Promise.all([img.decode(),clay.decode(),document.fonts.ready])
  const sky = g.createLinearGradient(0,0,0,675)
  sky.addColorStop(0,world==='desert'?'#137c91':'#3365aa')
  sky.addColorStop(1,world==='desert'?'#ffd893':'#d2ecff')
  g.fillStyle = sky
  g.fillRect(0, 0, page.width, page.height)
  const desert = world==='desert'
  g.fillStyle = desert?'#f5be72':'#acd3fb'
  g.fill(new Path2D(desert
    ? 'M0 391Q222 275 510 420T1200 354V675H0Z'
    : 'M0 401L205 210L386 430L548 267L722 398L1015 200L1200 363V675H0Z'))
  g.fillStyle = desert?'#ffc982':'#edf8ff'
  g.fill(new Path2D('M0 535Q290 397 625 473T1200 443V675H0Z'))
  const ink='#172d4b'
  for(let i=0;i<60;i++) for(let j=0;j<2;j++){
    g.fillStyle=(i+j)%2?ink:'white'
    g.fillRect(i*20,j*20,20,20)
  }
  g.textAlign = 'center'
  g.font = '78px Lilita'
  g.lineJoin='round'
  g.lineWidth=15
  g.strokeStyle=ink
  g.fillStyle='#ffce46'
  const heading=`${title}  ·  ${dnf?'DNF':place+'!'}`
  g.strokeText(heading,600,133,1050)
  g.fillText(heading,600,133,1050)
  g.save()
  g.translate(328, 347)
  g.rotate(-.07)
  g.shadowBlur = 20
  g.shadowColor = '#60221844'
  g.shadowOffsetY = 9
  g.fillStyle='white'
  g.fillRect(-174,-174,348,348)
  g.shadowColor='transparent'
  g.drawImage(img, -165, -165, 330, 330)
  g.fillStyle='#ffdb73ce'
  g.fillRect(-56,-193,112,41)
  g.restore()
  g.lineCap='round'
  const arrow=new Path2D('M498 266Q558 166 598 226C625 294 519 217 588 203Q647 187 687 251L643 242M687 251L689 210')
  g.translate(14,0)
  g.lineWidth=23;g.strokeStyle='white';g.stroke(arrow)
  g.lineWidth=11;g.strokeStyle=ink;g.stroke(arrow)
  g.translate(-14,0)
  g.save()
  g.shadowColor='#172d4b66';g.shadowBlur=14;g.shadowOffsetY=10
  g.drawImage(clay,680,155,390,390)
  g.restore()
  g.fillStyle=ink
  g.beginPath();g.roundRect(68,555,1064,90,24);g.fill()
  g.fillStyle='white'
  g.font = '44px Patrick'
  g.textBaseline='middle'
  g.fillText(line || 'My crayon wants a victory lap.', 600, 600, 1020)
  return new Promise<Blob>((resolve, reject) => page.toBlob(blob => blob ? resolve(blob) : reject(), 'image/png'))
}

export function Share(props: Props) {
  const [failed, fail] = useState(false)
  async function share() {
    fail(false)
    try {
      const file = new File([await picture(props)], 'finish.png', {type:'image/png'})
      if (navigator.share && navigator.canShare?.({files:[file]})) {
        try {
          await navigator.share({ files: [file], title })
          return
        } catch (e) { if ((e as Error).name === 'AbortError') return }
      }
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = file.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    } catch { fail(true) }
  }
  return <button className="sea-key" onClick={share}>{failed ? 'Retry picture' : 'Share'}</button>
}
