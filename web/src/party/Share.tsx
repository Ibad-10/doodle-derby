import { useState, type RefObject } from 'react'
import { title } from '../game'
import { places, placeName } from '../Podium'

type Props = {
  frame: RefObject<HTMLCanvasElement | null>
  rank: number
  count: number
  doodle: string
  ready: boolean
  line?: string
}

async function picture({ frame, rank, count, doodle, line }: Props) {
  const page = document.createElement('canvas')
  page.width = 1200
  page.height = 675
  const g = page.getContext('2d')!
  const img = new Image()
  img.src = doodle
  await img.decode()
  const source = frame.current
  if (!source?.width) throw Error('Missing podium')
  g.fillStyle = '#124859'
  g.fillRect(0, 0, page.width, page.height)
  g.fillStyle = '#fff4da'
  g.beginPath()
  g.roundRect(30, 30, 1140, 615, 48)
  g.fill()
  g.strokeStyle = '#c47a44'
  g.lineWidth = 4
  g.setLineDash([12,10])
  g.stroke()
  g.fillStyle = '#b62639'
  g.textAlign = 'center'
  g.font = '78px Lilita'
  g.fillText(`${title}  ·  ${placeName(rank)}!`, 600, 129, 1020)
  g.save()
  g.translate(328, 347)
  g.rotate(-.07)
  g.shadowBlur = 20
  g.shadowColor = '#60221844'
  g.shadowOffsetY = 9
  g.drawImage(img, -180, -180, 360, 360)
  g.restore()
  // The orthographic podium allocates one equal-width slice to each racer.
  const width = source.width / count
  const crop = document.createElement('canvas')
  crop.width = Math.floor(Math.min(width, source.height * .95))
  crop.height = source.height
  const x = (places(count).indexOf(rank) + .5) * width - crop.width / 2
  const ctx = crop.getContext('2d')!
  ctx.drawImage(source, x, 0, crop.width, crop.height, 0, 0, crop.width, crop.height)
  const pixels = ctx.getImageData(0, 0, crop.width, crop.height).data
  const first = pixels.findIndex((v,i) => i % 4 === 3 && v > 16)
  if (first < 0) throw Error('Racer still loading')
  const top = Math.floor(first / (4 * crop.width))
  const h = crop.height - top
  const scale = Math.min(490 / crop.width, 395 / h)
  g.drawImage(crop, 0, top, crop.width, h, 850 - crop.width * scale / 2, 540 - h * scale, crop.width * scale, h * scale)
  g.fillStyle = '#105247'
  g.font = '44px Patrick'
  g.fillText(line || 'My crayon wants a victory lap.', 600, 603, 1040)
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
  return <button disabled={!props.ready} onClick={share}>{failed ? 'Retry picture' : 'Share card'}</button>
}
