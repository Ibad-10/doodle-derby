import { cream, gold, ink, teal, type Model } from './clay'

export const pots: Model = (k, i) => {
  const clay = ['#d65128', '#ef7541', '#ce4831'][i]
  k.ball(clay, [0, 0, -.04], [.64, .64, .7], undefined, 12)
  k.tube(clay, [0, 0, .51], .32, .4, .44)
  k.tube(gold, [0, 0, .72], .48, .48, .13)
  k.tube(ink, [0, 0, .784], .36, .36, .02)
  k.tube(cream, [0, 0, 0], .66, .66, .28)
  k.tube(teal, [0, 0, 0], .675, .675, .13)
  for (const d of [-1, 1]) {
    k.ball(clay, [0, d * .5, .4], [.11, .24, .12], [-d * .53, 0, 0])
    k.ball(ink, [-.52, d * .16, .32], [.062, .067, .11])
  }
}
