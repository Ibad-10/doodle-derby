import { cream, gold, teal, type Model } from './clay'

export const geyser: Model = k => {
  k.tube('#b9542b', [0, 0, -.04], .79, .72, 2.08)
  for (let j = 0; j < 7; j++) {
    const a = j * Math.PI * 2 / 7
    k.ball(j % 2 ? '#f48134' : '#ffab40', [.66 * Math.cos(a), .66 * Math.sin(a), 0], [.19, .19, 1.08], undefined, 6)
  }
  k.tube(gold, [0, 0, .9], .84, .84, .19)
  k.tube(teal, [0, 0, 1.03], .81, .74, .15)
  for (const d of [-1, 1]) {
    k.box(cream, [0, d * .21, 1.12], [.145, .6, .036], 0, [0, 0, d * .64])
    k.box(cream, [-.807, d * .15, .35], [.05, .41, .1], 0, [-d * .64, 0, -d * .21])
  }
}
