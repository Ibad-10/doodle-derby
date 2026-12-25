import { cream, gold, ink, red, type Model } from './clay'

export const plough: Model = k => {
  k.box(red, [0, 0, 0], [.29, 5.2, .88], .14)
  for (const d of [-1, 1]) {
    k.box(ink, [.13 * d, 0, -.19], [.08, 5.08, .35], .035)
    for (let i = -6; i <= 6; i++) k.box(gold, [.175 * d, i * .378, -.19], [.023, .18, .36], 0, [.46, 0, 0])
    k.box(cream, [.095, d * 1.21, -.39], [.26, 2.51, .16], .075)
    k.ball(cream, [-.139, d * .24, .18], [.061, .17, .18])
    k.ball(ink, [-.192, d * .24, .15], [.04, .081, .096])
    k.box(ink, [-.17, d * .24, .31], [.05, .39, .065], 0, [d * .26, 0, 0])
  }
}
